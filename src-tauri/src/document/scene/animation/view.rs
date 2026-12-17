use super::super::{Change, Edit, Placement, Scene};
use super::Animation;
use serde::Deserialize;
use std::{collections::HashMap, sync::Arc};

#[derive(Default, Deserialize)]
pub(crate) struct View {
    #[serde(default)]
    pub owner: String,
    pub positions: HashMap<String, String>,
}

impl View {
    // Only an entered group runs on its own clock. Other slides retain their own playheads.
    fn target<'a>(&self, animation: &'a Animation, owner: &'a str, id: &str) -> Option<&'a str> {
        let index = animation.position(owner, &self.positions);
        if index == 0
            && !animation
                .transitions
                .get(owner)
                // Keep the edited endpoint identifiable after release, even
                // on the slide itself where ordinary edits go into layout.
                .is_some_and(|t| {
                    t.changes.contains_key(id)
                        || t.changes
                            .values()
                            .any(|p| p["widget"] == "handle" && p["object"] == id)
                })
        {
            return None;
        }
        animation.key(owner, index).ok()
    }

    pub(in crate::document) fn visible(&self, scene: &Scene) -> Result<Scene, &'static str> {
        scene.evaluate_local(
            &self.owner,
            scene.animation.position(&self.owner, &self.positions),
            1.,
            &self.positions,
        )
    }
}

impl Animation {
    // Position keys are absolute. Bézier offsets and constraint measurements
    // are relative, so neither should be shifted along with the endpoints.
    fn translate_axis(
        &mut self,
        id: &str,
        axis: &str,
        origin: &mut f64,
        delta: f64,
    ) -> Result<(), &'static str> {
        if delta == 0. {
            return Ok(());
        }
        *origin += delta;
        if !origin.is_finite() {
            return Err("invalid_position");
        }
        for step in self.transitions.values_mut() {
            if let Some(patch) = step.changes.get_mut(id)
                && let Some(value) = patch[axis].as_f64()
            {
                patch[axis] = serde_json::Number::from_f64(value + delta)
                    .ok_or("invalid_position")?
                    .into();
            }
        }
        Ok(())
    }
}

impl Scene {
    pub(in crate::document) fn edit_visible(
        &mut self,
        edit: Edit,
        view: &View,
    ) -> Result<Change, &'static str> {
        // Timeline commands have an explicit destination. Outline edits apply across time.
        match &edit {
            Edit::SaveTemplate { id, .. } if self.slides.contains_key(id) => {
                return self.apply(edit);
            }
            Edit::SaveTemplate { .. } => {
                let mut visible = view.visible(self)?;
                let change = visible.apply(edit)?;
                self.library = visible.library;
                return Ok(change);
            }
            Edit::ApplyTemplate { .. }
            | Edit::RemoveTemplate { .. }
            | Edit::Swatches { .. }
            | Edit::Animate { .. }
            | Edit::Pose { .. }
            | Edit::Group { .. }
            | Edit::Ungroup { .. }
            | Edit::Stack { .. }
            | Edit::DeleteItems { .. }
            | Edit::ImportSlides { .. }
            | Edit::AddSlide { .. }
            | Edit::MoveSlide { .. }
            | Edit::SetNotes { .. }
            | Edit::RenameSlide { .. } => return self.apply(edit),
            Edit::Paste { fragment } if !fragment.order.is_empty() => return self.apply(edit),
            Edit::Duplicate { copies, .. }
                if copies.keys().any(|id| self.slides.contains_key(id)) =>
            {
                return self.apply(edit);
            }
            _ if self.animation.sequences.is_empty() && self.animation.transitions.is_empty() => {
                return self.apply(edit);
            }
            _ => {}
        }
        let before = view.visible(self)?;
        let mut next = before.clone();
        let translate = matches!(
            &edit,
            Edit::MoveObject { .. }
                | Edit::MoveObjects { .. }
                | Edit::Arrange { .. }
                | Edit::SetPlacement {
                    field: Placement::X | Placement::Y,
                    ..
                }
        );
        let change = next.apply(edit)?;
        // Solve a transient pose so either end of a rigid span can drive the drag.
        // Only the resulting displacements persist, never the temporary keys.
        if translate
            && self
                .animation
                .transitions
                .values()
                .any(|t| t.changes.values().any(|p| p["widget"] == "handle"))
        {
            let mut trial = self.clone();
            for (id, object) in &next.objects {
                let (Some(previous), Some(parent)) =
                    (before.objects.get(id), object.parent.as_deref())
                else {
                    continue;
                };
                if previous == object || previous.parent != object.parent || object.frame.is_some()
                {
                    continue;
                }
                let owner = if object.groups.contains(&view.owner) {
                    &view.owner
                } else {
                    parent
                };
                let key = self
                    .animation
                    .key(owner, self.animation.position(owner, &view.positions))?;
                trial
                    .animation
                    .transitions
                    .entry(key.into())
                    .or_default()
                    .record_object(id, previous, object);
            }
            let solved = view.visible(&trial)?;
            for (id, object) in &mut next.objects {
                if let Some(end) = solved.objects.get(id)
                    && end.parent == object.parent
                    && object.frame.is_none()
                    && end.local != object.local
                {
                    let local = &mut Arc::make_mut(object).local;
                    local.x = end.local.x;
                    local.y = end.local.y;
                }
            }
        }
        // Retain structural changes from placement and duplication, but never bake
        // sampled properties into the base just because they were on screen.
        for (id, object) in &mut next.objects {
            let Some(parent) = object.parent.as_deref() else {
                continue;
            };
            let owner = object
                .groups
                .iter()
                .find(|g| **g == view.owner)
                .map_or(parent, String::as_str);
            let target = view.target(&self.animation, owner, id);
            let Some(previous) = before.objects.get(id) else {
                if let Some(key) = target.filter(|key| *key != owner) {
                    next.animation.introduced.insert(id.clone(), key.into());
                }
                continue;
            };
            if previous.parent != object.parent
                || previous.frame != object.frame
                || previous.groups != object.groups
            {
                continue;
            }
            if translate && previous != object && object.frame.is_none() {
                let destination = object.local;
                *object = self.objects[id].clone();
                let origin = &mut Arc::make_mut(object).local;
                next.animation.translate_axis(
                    id,
                    "x",
                    &mut origin.x,
                    destination.x - previous.local.x,
                )?;
                next.animation.translate_axis(
                    id,
                    "y",
                    &mut origin.y,
                    destination.y - previous.local.y,
                )?;
                continue;
            }
            if previous != object {
                let Some(key) = target else { continue };
                next.animation
                    .transitions
                    .entry(key.into())
                    .or_default()
                    .record_object(id, previous, object);
            }
            *object = self.objects[id].clone();
        }
        for (id, slide) in &mut next.slides {
            let previous = &before.slides[id];
            if previous == slide {
                *slide = self.slides[id].clone();
            } else if let Some(key) = view.target(&self.animation, id, id) {
                next.animation
                    .transitions
                    .entry(key.into())
                    .or_default()
                    .record_slide(id, previous, slide);
                let base = &self.slides[id];
                let slide = Arc::make_mut(slide);
                slide.gradient.clone_from(&base.gradient);
                slide.background.clone_from(&base.background);
                slide.opacity = base.opacity;
            }
        }
        next.reflow()?;
        next.validate_animation()?;
        *self = next;
        Ok(change)
    }
}
