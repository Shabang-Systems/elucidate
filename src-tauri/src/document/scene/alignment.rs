use super::{Point, Scene};
use serde::Serialize;
use std::{collections::HashMap, sync::Arc};

// One ID per rectangle. Axis entries store coordinate, perpendicular span, ID slot and opposite edge.
#[derive(Default, Serialize)]
pub(crate) struct Index {
    ids: Vec<String>,
    x: Vec<(f64, f64, f64, usize, f64)>,
    y: Vec<(f64, f64, f64, usize, f64)>,
}

impl Index {
    fn insert(&mut self, id: &str, origin: Point, width: f64, height: f64) {
        let slot = self.ids.len();
        self.ids.push(id.into());
        let Point { x, y } = origin;
        for fraction in [0., 0.5, 1.] {
            self.x.push((
                x + width * fraction,
                y,
                y + height,
                slot,
                x + width * (1. - fraction),
            ));
            self.y.push((
                y + height * fraction,
                x,
                x + width,
                slot,
                y + height * (1. - fraction),
            ));
        }
    }

    fn sorted(mut self) -> Self {
        for axis in [&mut self.x, &mut self.y] {
            axis.sort_by(|a, b| a.0.total_cmp(&b.0));
        }
        self
    }
}

// Derived from the accepted scene only. The history tree never retains these indexes.
#[derive(Serialize)]
pub(crate) struct Alignment {
    root: Index,
    slides: HashMap<String, Index>,
}

impl Alignment {
    pub(crate) fn new(scene: &Scene, previous: Option<&Scene>) -> Self {
        let mut root = Index::default();
        let mut slides = HashMap::new();
        for id in &scene.order {
            let slide = &scene.slides[id];
            root.insert(id, slide.origin, slide.width, slide.height);
            // Translation and renaming preserve this entire local index. Check
            // child references too, since moving within a slide keeps its list.
            if let Some(old) = previous
                && let Some(frame) = old.slides.get(id)
                && frame.width == slide.width
                && frame.height == slide.height
                && frame.children == slide.children
                && slide
                    .children
                    .iter()
                    .all(|key| Arc::ptr_eq(&old.objects[key], &scene.objects[key]))
            {
                continue;
            }
            let mut local = Index::default();
            local.insert(id, Point::default(), slide.width, slide.height);
            for child in &slide.children {
                let object = &scene.objects[child];
                local.insert(child, object.local, object.width, object.height);
            }
            slides.insert(id.clone(), local.sorted());
        }
        for id in &scene.object_order {
            let object = &scene.objects[id];
            if object.parent.is_none() {
                root.insert(id, object.local, object.width, object.height);
            }
        }
        Self {
            root: root.sorted(),
            slides,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::Edit;
    use super::*;

    #[test]
    fn moving_a_frame_only_translates_root_anchors() {
        let mut scene = Scene::default();
        let origin = Point { x: 50., y: -20. };
        scene
            .apply(Edit::AddSlide {
                id: "frame".into(),
                origin,
            })
            .unwrap();
        scene
            .apply(Edit::AddObject {
                content: Default::default(),
                absolute: false,
                pointer: None,
                id: "child".into(),
                origin,
                width: 40.,
                height: 60.,
            })
            .unwrap();
        let original = scene.clone();
        let before = Alignment::new(&scene, None);
        assert_eq!(before.root.ids, ["frame"]);
        assert_eq!(before.slides["frame"].ids, ["frame", "child"]);
        assert_eq!(before.slides["frame"].x[2], (20., 0., 60., 1, 20.));
        scene
            .apply(Edit::MoveSlide {
                id: "frame".into(),
                origin: Point::default(),
            })
            .unwrap();
        assert!(Alignment::new(&scene, Some(&original)).slides.is_empty());
        let after = Alignment::new(&scene, None);
        assert_eq!(after.slides["frame"].x, before.slides["frame"].x);
        assert_eq!(after.slides["frame"].y, before.slides["frame"].y);
        assert_eq!(after.root.x[1], (960., 0., 1080., 0, 960.));
        assert_eq!(after.root.y[2], (1080., 0., 1920., 0, 0.));
        scene
            .apply(Edit::MoveObject {
                id: "child".into(),
                origin: Point { x: 80., y: 10. },
                absolute: false,
                pointer: Point::default(),
            })
            .unwrap();
        let updated = Alignment::new(&scene, Some(&original));
        assert_eq!(updated.slides["frame"].x[1].0, 80.);
    }
}
