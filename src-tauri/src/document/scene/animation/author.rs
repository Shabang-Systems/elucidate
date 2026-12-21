use super::super::{Change, Edit, Object, Point, Scene};
use super::Transition;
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
        let inserted: Vec<_> = match &edit {
            Edit::AddObject { id, .. } => vec![id.clone()],
            Edit::Paste { fragment } if fragment.order.is_empty() => fragment.object_order.clone(),
            Edit::ImportPdf { pages, .. } => pages
                .iter()
                .flat_map(|p| p.items.iter().map(|i| i.id.clone()))
                .collect(),
            _ => Vec::new(),
        };
        if !inserted.is_empty() {
            let change = self.apply(edit)?;
            for id in inserted {
                let object = Arc::make_mut(self.objects.get_mut(&id).unwrap());
                if let Some(groups) = &groups {
                    object.groups.splice(0..0, groups.iter().cloned());
                }
                if index > 0
                    && (object.parent.as_deref() == Some(owner)
                        || object.groups.iter().any(|g| g == owner))
                {
                    self.animation.introduced.insert(id, key.clone());
                }
            }
            return Ok(change);
        }
        let old = self.evaluate_local(owner, index, 1., &Default::default())?;
        let mut next = old.clone();
        // A pose never alters ownership, even if the drag ends over another slide.
        match edit {
            Edit::MoveObjects { ids, delta } if delta.valid() => {
                for id in &ids {
                    if self.has_ancestor(id, |parent| ids.iter().any(|key| key == parent)) {
                        continue;
                    }
                    let obj = Arc::make_mut(next.objects.get_mut(id).ok_or("unknown_object")?);
                    obj.translate_pose(delta);
                }
            }
            Edit::MoveObject { id, origin, .. } if origin.valid() => {
                let obj = Arc::make_mut(next.objects.get_mut(&id).ok_or("unknown_object")?);
                let base = obj
                    .parent
                    .as_ref()
                    .map_or(Point::default(), |p| next.slides[p].origin);
                obj.translate_pose(Point {
                    x: origin.x - base.x - obj.local.x,
                    y: origin.y - base.y - obj.local.y,
                });
            }
            Edit::DeleteItems { ids } => {
                for id in ids {
                    Arc::make_mut(next.objects.get_mut(&id).ok_or("unknown_object")?)
                        .playback
                        .show = false;
                }
            }
            Edit::ApplyTemplate {
                id,
                name,
                size,
                pdf_font,
            } => {
                if id != owner
                    && self.objects.get(&id).and_then(|o| o.parent.as_deref()) != Some(owner)
                {
                    return Err("invalid_pose_edit");
                }
                next.apply_template(id, name, size, pdf_font, Some((&key, index)))?;
                self.animation = std::mem::take(&mut next.animation);
                for added in &next.object_order[self.object_order.len()..] {
                    self.object_order.push(added.clone());
                    self.objects
                        .insert(added.clone(), next.objects[added].clone());
                }
                self.reflow()?;
            }
            Edit::SetStyle { .. }
            | Edit::SetHtml { .. }
            | Edit::SetSvg { .. }
            | Edit::SetMath { .. }
            | Edit::SetText { .. }
            | Edit::SetLayout { .. }
            | Edit::SetGradient { .. }
            | Edit::SetBackground { .. }
            | Edit::SetArcs { .. }
            | Edit::SetCrops { .. }
            | Edit::SetImageShear { .. }
            | Edit::SetTiles { .. }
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
        for (id, previous) in &old.objects {
            step.record_object(id, previous, &next.objects[id]);
        }
        if let Some(slide) = next.slides.get(owner) {
            let previous = &old.slides[owner];
            step.record_slide(owner, previous, slide);
        }
        self.validate_animation()?;
        Ok(Change::Animate)
    }
}

impl Object {
    fn translate_pose(&mut self, delta: Point) {
        if self.frame.is_some() {
            let offset = self.playback.frame_offset.get_or_insert([0., 0.]);
            offset[0] += delta.x;
            offset[1] += delta.y;
        } else {
            self.local.x += delta.x;
            self.local.y += delta.y;
        }
    }
}

impl Transition {
    pub(super) fn record_object(&mut self, id: &str, previous: &Object, object: &Object) {
        if previous == object {
            return;
        }
        let destination = object.properties();
        if let Some(mut patch) = changes(&previous.properties(), &destination) {
            if patch.pointer("/style/gradient").is_some() {
                patch["style"]["gradient"] = destination["style"]["gradient"].clone();
            }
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
                merge(self.changes.entry(id.into()).or_insert(Value::Null), &patch);
            }
        }
    }
    pub(super) fn record_slide(
        &mut self,
        owner: &str,
        previous: &super::super::Slide,
        slide: &super::super::Slide,
    ) {
        let mut patch = json!({});
        if previous.gradient != slide.gradient {
            patch["gradient"] = json!(slide.gradient);
        }
        if previous.background != slide.background {
            patch["background"] = json!(slide.background);
        }
        if previous.opacity != slide.opacity {
            patch["opacity"] = json!(slide.opacity);
        }
        if patch != json!({}) {
            merge(
                self.changes.entry(owner.into()).or_insert(Value::Null),
                &patch,
            );
        }
    }
}
