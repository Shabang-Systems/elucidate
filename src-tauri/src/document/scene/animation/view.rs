use super::super::{Change, Content, Edit, Placement, Scene};
use serde::Deserialize;
use serde_json::json;
use std::{collections::HashMap, sync::Arc};

#[derive(Default, Deserialize)]
pub(crate) struct View {
    #[serde(default)]
    pub owner: String,
    pub positions: HashMap<String, String>,
}

impl View {
    pub(in crate::document) fn preview(
        &self,
        scene: &Scene,
        edit: Edit,
    ) -> Result<Scene, &'static str> {
        let action = match &edit {
            Edit::Pose { edit, .. } => edit.as_ref(),
            other => other,
        };
        let Edit::ApplyTemplate { id, .. } = action else {
            let mut visible = self.visible(scene)?;
            visible.apply(edit)?;
            visible.inherit_visibility();
            return Ok(visible);
        };

        // A frame template can replace children or key their parent's layout.
        // Run the real edit before evaluating the playhead, then send just
        // the resulting subtree to the dialog, without the library or tracks.
        let root = id.clone();
        let mut trial = scene.clone();
        trial.edit_visible(edit, self)?;
        let mut visible = self.visible(&trial)?;
        visible.inherit_visibility();
        let mut preview = Scene::default();
        // Object order is preorder. Keep slide-local coordinates and the
        // parent ID so the caller can resolve page fields in the full deck.
        for id in visible.object_order {
            let object = &visible.objects[&id];
            if id != root && !object.frame.as_ref().is_some_and(|key| preview.objects.contains_key(key)) {
                continue;
            }
            preview.objects.insert(id.clone(), object.clone());
            preview.object_order.push(id);
        }
        Ok(preview)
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
            // Only container templates replace the subtree. Leaf templates
            // change the displayed style like any other Design edit.
            Edit::ApplyTemplate { id, .. }
                if self.slides.contains_key(id)
                    || self.objects.get(id).is_some_and(|o| matches!(o.content, Content::Frame { .. })) =>
            {
                return self.apply(edit);
            }
            Edit::SetDefaultTemplate { .. }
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
            | Edit::ReplaceFonts { .. }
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
                if previous == object
                    || previous.parent != object.parent
                    || previous.frame.is_some()
                    || object.frame.is_some()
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
                    && end.frame.is_none()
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
            let Some(previous) = before.objects.get(id) else {
                let index = self.animation.position(owner, &view.positions);
                if index > 0 {
                    let key = self.animation.key(owner, index)?;
                    next.animation.introduced.insert(id.clone(), key.into());
                }
                continue;
            };
            if previous.frame != object.frame && translate {
                // Keep placement and sizing, but never bake sampled text or styles into Design.
                let placed = Arc::make_mut(object);
                let base = &self.objects[id];
                placed.content.clone_from(&base.content);
                placed.style.clone_from(&base.style);
                placed.playback.clone_from(&base.playback);
                if placed.frame.is_none() {
                    let [dx, dy] = previous.playback.frame_offset.unwrap_or_default();
                    placed.local.x -= dx;
                    placed.local.y -= dy;
                }
            }
            if previous.parent != object.parent
                || previous.frame != object.frame
                || previous.groups != object.groups
            {
                continue;
            }
            let base = &self.objects[id];
            if previous == object {
                *object = base.clone();
                continue;
            }
            let mut after = object.properties();
            let prior = previous.properties();
            // Layout owns these derived coordinates.
            if object.frame.is_some() {
                for field in ["x", "y", "width", "height"] {
                    after[field] = prior[field].clone();
                }
            }
            let defaults = base.properties();
            let value = next
                .animation
                .rebase_design(id, defaults.clone(), prior, after);
            if value == defaults {
                *object = base.clone();
                continue;
            }
            let mut updated: super::super::Object =
                serde_json::from_value(value.clone()).map_err(|_| "invalid_pose")?;
            if value["style"] == defaults["style"] {
                updated.style.clone_from(&base.style);
            }
            if value["content"] == defaults["content"] {
                updated.content.clone_from(&base.content);
            }
            *object = Arc::new(updated);
        }
        for (id, slide) in &mut next.slides {
            let previous = &before.slides[id];
            if previous == slide {
                *slide = self.slides[id].clone();
            } else {
                let mut base = json!(self.slides[id]);
                // Sampling resolves an unset background to white.
                if base["background"].is_null() && previous.background != slide.background {
                    base["background"] = json!("#FFFFFF");
                }
                let value = next.animation.rebase_design(id, base, json!(previous), json!(slide));
                *slide = Arc::new(serde_json::from_value(value).map_err(|_| "invalid_pose")?);
            }
        }
        next.reflow()?;
        next.validate_animation()?;
        *self = next;
        Ok(change)
    }
}
