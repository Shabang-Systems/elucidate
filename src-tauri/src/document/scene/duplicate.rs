use super::{Change, Point, Scene};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;

impl Scene {
    // The client reserves IDs for the optimistic preview. Only the document supplies content.
    pub(super) fn duplicate(
        &mut self,
        copies: HashMap<String, String>,
        mut groups: HashMap<String, String>,
        delta: Point,
        pointer: Point,
        absolute: bool,
    ) -> Result<Change, &'static str> {
        let reserved: HashSet<_> = groups.values().collect();
        if reserved.len() != groups.len()
            || reserved.iter().any(|id| {
                id.len() != 36
                    || uuid::Uuid::try_parse(id).is_err()
                    || self.objects.contains_key(*id)
                    || self.slides.contains_key(*id)
            })
            || copies.values().any(|id| reserved.contains(id))
            || self
                .objects
                .values()
                .any(|o| o.groups.iter().any(|g| reserved.contains(g)))
        {
            return Err("invalid_group_id");
        }
        if copies.is_empty()
            || !delta.valid()
            || !pointer.valid()
            || copies.values().collect::<HashSet<_>>().len() != copies.len()
            || copies.values().any(|id| {
                id.is_empty() || self.objects.contains_key(id) || self.slides.contains_key(id)
            })
        {
            return Err("invalid_duplicate");
        }
        let frames: Vec<_> = self
            .order
            .iter()
            .filter(|id| copies.contains_key(*id))
            .cloned()
            .collect();
        let objects: Vec<_> = self
            .object_order
            .iter()
            .filter(|id| copies.contains_key(*id))
            .cloned()
            .collect();
        if frames.len() + objects.len() != copies.len() {
            return Err("unknown_source");
        }
        let single_root = objects
            .iter()
            .filter(|key| {
                self.objects[*key]
                    .frame
                    .as_ref()
                    .is_none_or(|id| !copies.contains_key(id))
            })
            .count()
            == 1;
        for source in frames {
            let mut slide = (*self.slides[&source]).clone();
            slide.origin.x += delta.x;
            slide.origin.y += delta.y;
            if !slide.origin.valid() {
                return Err("invalid_position");
            }
            for child in &mut slide.children {
                *child = copies.get(child).ok_or("missing_child")?.clone();
            }
            let id = copies[&source].clone();
            self.order.push(id.clone());
            self.slides.insert(id, Arc::new(slide));
        }

        for source in objects {
            let id = &copies[&source];
            let mut object = (*self.objects[&source]).clone();
            for group in &mut object.groups {
                *group = groups
                    .entry(group.clone())
                    .or_insert_with(|| uuid::Uuid::new_v4().to_string())
                    .clone();
            }
            self.object_order.push(id.clone());
            if let Some(frame) = object.frame.as_ref().and_then(|key| copies.get(key)) {
                object.frame = Some(frame.clone());
                if let Some(parent) = object.parent.as_ref().and_then(|p| copies.get(p)) {
                    object.parent = Some(parent.clone());
                }
                self.objects.insert(id.clone(), Arc::new(object));
                continue;
            }
            if let Some(parent) = object.parent.as_ref().and_then(|p| copies.get(p)) {
                object.parent = Some(parent.clone());
                self.objects.insert(id.clone(), Arc::new(object));
                continue;
            }
            let origin = self.world_origin(&object, delta);
            object.parent = None;
            self.objects.insert(id.clone(), Arc::new(object));
            if single_root {
                self.place(id, origin, pointer, absolute)?;
            } else {
                self.place_centered(id, origin)?;
            }
        }
        groups.extend(copies);
        let tracks = self.animation.copied_sequences(groups);
        self.animation.extend_tracks(tracks);
        Ok(Change::Duplicate)
    }
}

#[cfg(test)]
mod tests {
    use crate::document::{Command, Document, History};
    use serde_json::json;

    #[test]
    fn copied_slide_keeps_independent_children_and_undo_path() {
        let mut history = History::new(Document::new(800.));
        for value in [
            json!({"type":"addSlide","id":"s","origin":{"x":10,"y":20}}),
            json!({"type":"addObject","id":"a","origin":{"x":60,"y":110},"width":80,"height":50,
                "content":{"kind":"text","text":"original"}}),
            json!({"type":"arrange","ids":["a"],"action":"centerX"}),
            json!({"type":"duplicate","copies":{"s":"copy","a":"b"},"delta":{"x":2200,"y":30},"pointer":{"x":2210,"y":50}}),
            json!({"type":"setText","id":"b","text":"changed"}),
        ] {
            let edit = serde_json::from_value(value).unwrap();
            Command::Edit { edit }.apply(&mut history).unwrap();
        }
        let scene = &history.current().scene;
        assert_eq!(scene.slides["copy"].children, ["b"]);
        assert_eq!(scene.slides["s"].children, ["a"]);
        assert_eq!(scene.objects["b"].parent.as_deref(), Some("copy"));
        assert_eq!(scene.objects["b"].local.x, 920.);
        assert_ne!(scene.objects["a"].content, scene.objects["b"].content);
        history.undo();
        let scene = &history.current().scene;
        assert_eq!(scene.objects["a"].content, scene.objects["b"].content);
        history.undo();
        assert_eq!(history.current().scene.object_order, ["a"]);
        assert_eq!(history.current().scene.order, ["s"]);
        history.redo();
        assert_eq!(history.current().scene.object_order, ["a", "b"]);
    }
}
