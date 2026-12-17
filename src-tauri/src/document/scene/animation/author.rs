use super::super::{Change, Edit, Point, Scene};
use super::interpolate::{changes, merge};
use serde_json::{Value, json};
use std::sync::Arc;

impl Scene {
    pub(in crate::document::scene) fn pose(
        &mut self,
        owner: &str,
        index: usize,
        edit: Edit,
    ) -> Result<Change, &'static str> {
        let key = self.animation.key(owner, index)?.to_owned();
        let groups = self.objects.values().find_map(|o| {
            o.groups
                .iter()
                .position(|g| g == owner)
                .map(|i| o.groups[..=i].to_vec())
        });
        if !self.slides.contains_key(owner) && groups.is_none() {
            return Err("unknown_sequence");
        }
        if let Edit::AddObject { ref id, .. } = edit {
            let id = id.clone();
            let change = self.apply(edit)?;
            let object = Arc::make_mut(self.objects.get_mut(&id).unwrap());
            if let Some(groups) = groups {
                object.groups = groups;
            }
            if index > 0
                && (object.parent.as_deref() == Some(owner)
                    || object.groups.iter().any(|g| g == owner))
            {
                self.animation.introduced.insert(id, key);
            }
            return Ok(change);
        }
        let old = self.evaluate(owner, index, 1.)?;
        let mut next = old.clone();
        // A pose never alters ownership, even if the drag ends over another slide.
        match edit {
            Edit::MoveObjects { ids, delta } if delta.valid() => {
                for id in ids {
                    let obj = Arc::make_mut(next.objects.get_mut(&id).ok_or("unknown_object")?);
                    obj.local.x += delta.x;
                    obj.local.y += delta.y;
                }
            }
            Edit::MoveObject { id, origin, .. } if origin.valid() => {
                let obj = Arc::make_mut(next.objects.get_mut(&id).ok_or("unknown_object")?);
                let base = obj
                    .parent
                    .as_ref()
                    .map_or(Point::default(), |p| next.slides[p].origin);
                obj.local = Point {
                    x: origin.x - base.x,
                    y: origin.y - base.y,
                };
            }
            Edit::DeleteItems { ids } => {
                for id in ids {
                    Arc::make_mut(next.objects.get_mut(&id).ok_or("unknown_object")?)
                        .playback
                        .show = false;
                }
            }
            Edit::SetStyle { .. }
            | Edit::SetText { .. }
            | Edit::SetLayout { .. }
            | Edit::SetBackground { .. }
            | Edit::SetArcs { .. }
            | Edit::SetPath(_)
            | Edit::SetPlacement { .. }
            | Edit::TransformSelection { .. }
            | Edit::ResizeGroup { .. }
            | Edit::ResizeObject { .. }
            | Edit::EqualizeChildren { .. }
            | Edit::Arrange { .. } => {
                next.apply(edit)?;
            }
            _ => return Err("invalid_pose_edit"),
        }
        let step = self.animation.transitions.entry(key).or_default();
        for (id, object) in &next.objects {
            let previous = &old.objects[id];
            if previous == object {
                continue;
            }
            if let Some(mut patch) = changes(&previous.properties(), &object.properties()) {
                let fields = patch.as_object_mut().unwrap();
                for field in ["parent", "frame", "groups"] {
                    fields.remove(field);
                }
                if object.frame.is_some() {
                    for field in ["x", "y", "width", "height"] {
                        fields.remove(field);
                    }
                }
                if !fields.is_empty() {
                    merge(
                        step.changes.entry(id.clone()).or_insert(Value::Null),
                        &patch,
                    );
                }
            }
        }
        if let Some(slide) = next.slides.get(owner) {
            let previous = &old.slides[owner];
            let mut patch = json!({});
            if previous.background != slide.background {
                patch["background"] = json!(slide.background);
            }
            if previous.opacity != slide.opacity {
                patch["opacity"] = json!(slide.opacity);
            }
            if patch != json!({}) {
                merge(
                    step.changes.entry(owner.into()).or_insert(Value::Null),
                    &patch,
                );
            }
        }
        self.validate_animation()?;
        Ok(Change::Animate)
    }
}
