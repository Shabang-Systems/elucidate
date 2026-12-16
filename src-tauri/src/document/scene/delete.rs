use super::{Change, Scene};
use std::{collections::HashSet, sync::Arc};

impl Scene {
    pub(super) fn delete(&mut self, ids: Vec<String>) -> Result<Change, &'static str> {
        let mut removed: HashSet<_> = ids.iter().cloned().collect();
        if removed.is_empty()
            || removed
                .iter()
                .any(|id| !self.slides.contains_key(id) && !self.objects.contains_key(id))
        {
            return Err("unknown_item");
        }
        // The history label describes the selection, including when a slide owns many objects.
        let change = if removed.len() > 1 {
            Change::DeleteItems
        } else if self.slides.contains_key(&ids[0]) {
            Change::DeleteSlide
        } else {
            Change::DeleteObject
        };
        for id in &ids {
            if let Some(frame) = self.slides.remove(id) {
                removed.extend(frame.children.iter().cloned());
            }
        }
        for id in &self.object_order {
            if self.objects[id]
                .frame
                .as_ref()
                .is_some_and(|p| removed.contains(p))
            {
                removed.insert(id.clone());
            }
        }
        let mut parents = HashSet::new();
        for id in &removed {
            if let Some(object) = self.objects.remove(id)
                && let Some(parent) = &object.parent
            {
                parents.insert(parent.clone());
            }
        }
        for id in parents {
            if let Some(slide) = self.slides.get_mut(&id) {
                Arc::make_mut(slide)
                    .children
                    .retain(|child| !removed.contains(child));
            }
        }
        self.order.retain(|id| !removed.contains(id));
        self.object_order.retain(|id| !removed.contains(id));
        Ok(change)
    }
}

#[cfg(test)]
mod tests {
    use super::super::{Content, Edit, Point};
    use crate::document::{Command, Document, History};

    #[test]
    fn deleting_a_slide_removes_only_its_children_and_undo_restores_them() {
        let mut history = History::new(Document::new(800.));
        let origin = Point { x: -200., y: 100. };
        let point = Point { x: 80., y: 120. };
        for (id, children) in [("under", &["other"][..]), ("top", &["a", "b", "c"][..])] {
            Command::Edit {
                edit: Edit::AddSlide {
                    id: id.into(),
                    origin,
                },
            }
            .apply(&mut history)
            .unwrap();
            for &id in children {
                Command::Edit {
                    edit: Edit::AddObject {
                        id: id.into(),
                        origin: point,
                        absolute: false,
                        pointer: None,
                        content: Content::Circle { arc: None },
                        width: 50.,
                        height: 50.,
                    },
                }
                .apply(&mut history)
                .unwrap();
            }
        }
        let delete = |ids: &[&str]| Command::Edit {
            edit: Edit::DeleteItems {
                ids: ids.iter().map(|s| s.to_string()).collect(),
            },
        };
        assert!(delete(&["a", "unknown"]).apply(&mut history).is_err());
        delete(&["a", "c"]).apply(&mut history).unwrap();
        let scene = &history.current().scene;
        assert_eq!(scene.object_order, ["other", "b"]);
        assert_eq!(scene.slides["top"].children, ["b"]);
        history.undo();
        assert_eq!(
            history.current().scene.slides["top"].children,
            ["a", "b", "c"]
        );
        delete(&["top"]).apply(&mut history).unwrap();
        let scene = &history.current().scene;
        assert_eq!(scene.order, ["under"]);
        assert_eq!(scene.object_order, ["other"]);
        assert_eq!(scene.objects.len(), 1);
        assert_eq!(scene.slides["under"].children, ["other"]);
        assert_eq!(scene.objects["other"].parent.as_deref(), Some("under"));
        history.undo();
        let scene = &history.current().scene;
        assert_eq!(scene.order, ["under", "top"]);
        assert_eq!(scene.object_order, ["other", "a", "b", "c"]);
        assert_eq!(scene.slides["top"].children, ["a", "b", "c"]);
        assert_eq!(scene.objects["a"].parent.as_deref(), Some("top"));
        assert_eq!(scene.objects["a"].local, Point { x: 280., y: 20. });
        history.redo();
        assert_eq!(history.current().scene.object_order, ["other"]);
        assert_eq!(history.current().scene.objects.len(), 1);
    }
}
