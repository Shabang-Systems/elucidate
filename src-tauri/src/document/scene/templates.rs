use super::{
    Change, Content, Object, Scene, Slide,
    animation::{Animation, Playback, changes, merge},
    style::valid_color,
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::{
    collections::{BTreeMap, HashMap},
    sync::Arc,
};
use uuid::Uuid;

#[derive(Default, Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Library {
    pub swatches: Vec<String>,
    pub templates: Vec<Template>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub defaults: BTreeMap<String, String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub(super) struct Template {
    pub(super) name: String,
    pub(super) kind: String,
    root: String,
    slide: Option<Slide>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) animation: Option<Animation>,
    pub(super) objects: Vec<(String, Object)>,
}

impl Template {
    // The renderer can identify an embedded subset from a legacy PDF operator.
    // Only accept that hint for the source document of this text template.
    pub(super) fn bind_pdf_font(&mut self, font: Option<String>) -> Result<(), &'static str> {
        let Some(font) = font else { return Ok(()) };
        let (_, root) = self
            .objects
            .iter_mut()
            .find(|(id, _)| self.kind == "text" && id == &self.root)
            .ok_or("invalid_template")?;
        let pdf = root.pdf.as_ref().ok_or("invalid_template")?;
        if !font
            .strip_prefix(&format!("pdf:{pdf}#"))
            .is_some_and(|name| !name.is_empty())
        {
            return Err("invalid_template");
        }
        let typography = root
            .style
            .as_mut()
            .and_then(|s| s.typography.as_mut())
            .ok_or("invalid_template")?;
        typography.font = font;
        Ok(())
    }
}

impl Library {
    pub(super) fn validate(&self) -> Result<(), &'static str> {
        if !self.swatches.iter().all(|s| valid_color(s)) {
            return Err("invalid_swatch");
        }
        for (kind, name) in &self.defaults {
            if !self
                .templates
                .iter()
                .any(|t| &t.kind == kind && &t.name == name)
            {
                return Err("unknown_template");
            }
        }
        for template in &self.templates {
            if template.name.trim().is_empty() || template.name.contains(['\n', '\r']) {
                return Err("invalid_template_name");
            }
            for (_, object) in &template.objects {
                object.resolved(serde_json::json!(object), false)?;
            }
        }
        Ok(())
    }
}

impl Scene {
    fn template_kind(&self, id: &str) -> Result<String, &'static str> {
        if self.slides.contains_key(id) {
            return Ok("slide".into());
        }
        let content = &self.objects.get(id).ok_or("unknown_object")?.content;
        let value = serde_json::json!(content);
        Ok(value["tool"]
            .as_str()
            .unwrap_or_else(|| value["kind"].as_str().unwrap())
            .to_owned())
    }

    pub(super) fn save_template(
        &mut self,
        id: String,
        name: String,
        pdf_font: Option<String>,
    ) -> Result<Change, &'static str> {
        let kind = self.template_kind(&id)?;
        let slide = self.slides.get(&id).map(|slide| Slide {
            notes: None,
            ..(**slide).clone()
        });
        let objects: Vec<_> = self
            .object_order
            .iter()
            .filter(|key| {
                **key == id
                    || self.objects[*key].parent.as_ref() == Some(&id)
                    || self.has_ancestor(key, |p| p == id)
            })
            .map(|key| (key.clone(), (*self.objects[key]).clone()))
            .collect();
        let animation = slide.as_ref().map(|_| {
            let ids = objects
                .iter()
                .flat_map(|(key, object)| std::iter::once(key).chain(object.groups.iter()))
                .chain(std::iter::once(&id));
            self.animation
                .copied_sequences(ids.map(|key| (key.clone(), key.clone())).collect())
        });
        let library = Arc::make_mut(&mut self.library);
        library
            .templates
            .retain(|t| t.kind != kind || t.name != name);
        let mut template = Template {
            name,
            kind,
            root: id,
            slide,
            animation,
            objects,
        };
        template.bind_pdf_font(pdf_font)?;
        library.templates.push(template);
        library.validate()?;
        Ok(Change::SaveTemplate)
    }

    pub(super) fn apply_default(&mut self, id: String) -> Result<(), &'static str> {
        if !self.library.defaults.is_empty() {
            let kind = self.template_kind(&id)?;
            if let Some(name) = self.library.defaults.get(&kind) {
                self.apply_template(id, name.clone(), None, None, None)?;
            }
        }
        Ok(())
    }

    pub(super) fn apply_template(
        &mut self,
        id: String,
        name: String,
        size: Option<[f64; 2]>,
        pdf_font: Option<String>,
        pose: Option<(&str, usize)>,
    ) -> Result<Change, &'static str> {
        let kind = self.template_kind(&id)?;
        let mut template = self
            .library
            .templates
            .iter()
            .find(|t| t.name == name && t.kind == kind)
            .ok_or("unknown_template")?
            .clone();
        template.bind_pdf_font(pdf_font)?;
        let parent = if let Some(slide) = template.slide {
            let target = Arc::make_mut(self.slides.get_mut(&id).ok_or("invalid_template")?);
            target.background = slide
                .background
                .or_else(|| pose.map(|_| "#FFFFFF".to_owned()));
            target.gradient = slide.gradient;
            target.opacity = slide.opacity;
            // The destination keeps its incoming and outgoing slide routes.
            if pose.is_none() {
                self.animation.sequences.remove(&id);
                self.animation.transitions.remove(&id);
                self.animation.handles.retain(|h| h.owner != id);
            }
            Some(id.clone())
        } else {
            let target = Arc::make_mut(self.objects.get_mut(&id).ok_or("invalid_template")?);
            let (_, root) = template
                .objects
                .iter()
                .find(|(key, _)| key == &template.root)
                .ok_or("invalid_template")?;
            target.playback.opacity = root.playback.opacity;
            target.playback.rotation = root.playback.rotation;
            let mut style = root.style.clone().unwrap_or_else(|| (&root.content).into());
            if let (Content::Text { text: from, .. }, Content::Text { text: to, .. }) =
                (&root.content, &target.content)
            {
                style.fit_text(from, to);
            }
            target.apply_measured_style(style, size)?;
            match (&mut target.content, &root.content) {
                (Content::Frame { layout }, Content::Frame { layout: source }) => {
                    *layout = source.clone();
                    // Adding siblings would also reflow the frame at earlier keys.
                    if pose.is_some() {
                        return Ok(Change::ApplyTemplate);
                    }
                }
                (Content::Circle { arc }, Content::Circle { arc: source }) => *arc = *source,
                _ => return Ok(Change::ApplyTemplate),
            }
            target.parent.clone()
        };
        // Rebuild the subtree as one undoable edit. No UUID owned by the
        // template is installed in the target deck, even on repeated use.
        let previous: Vec<_> = self
            .object_order
            .iter()
            .filter(|key| {
                let o = &self.objects[*key];
                o.parent.as_ref() == Some(&id) || o.frame.as_ref() == Some(&id)
            })
            .cloned()
            .collect();
        if pose.is_some() {
            for key in previous {
                Arc::make_mut(self.objects.get_mut(&key).unwrap())
                    .playback
                    .show = false;
            }
        } else if !previous.is_empty() {
            self.delete(previous)?;
        }
        let mut copies = HashMap::from([(template.root.clone(), id.clone())]);
        let mut groups = HashMap::new();
        for (key, mut object) in template.objects {
            if key == template.root {
                continue;
            }
            let fresh = Uuid::new_v4().to_string();
            object.parent = parent.clone();
            if let Some(frame) = object.frame.as_mut() {
                *frame = copies.get(frame).ok_or("invalid_template_frame")?.clone();
            }
            // Frame templates capture a pose. Layout stores only rotation and
            // opacity, so keep the remaining values on the slide's opening key.
            if kind == "frame"
                && let Some(owner) = &parent
            {
                object.playback.reveal = None;
                let layout = Playback {
                    rotation: object.playback.rotation,
                    opacity: object.playback.opacity,
                    ..Default::default()
                };
                if object.playback != layout {
                    if let Some(patch) = changes(&json!(layout), &json!(object.playback)) {
                        self.animation
                            .transitions
                            .entry(owner.clone())
                            .or_default()
                            .changes
                            .insert(fresh.clone(), patch);
                    }
                    object.playback = layout;
                }
            }
            for group in &mut object.groups {
                *group = groups
                    .entry(group.clone())
                    .or_insert_with(|| Uuid::new_v4().to_string())
                    .clone();
            }
            if let Some((start, index)) = pose
                && index > 0
            {
                self.animation
                    .introduced
                    .insert(fresh.clone(), start.to_owned());
            }
            copies.insert(key, fresh.clone());
            self.object_order.push(fresh.clone());
            self.objects.insert(fresh, Arc::new(object));
        }
        if let Some(animation) = template.animation {
            copies.extend(groups);
            let mut tracks = animation.copied_sequences(copies);
            if let Some((start, index)) = pose {
                // Place the template's initial pose on this key, then insert its builds.
                if let Some(frames) = tracks.sequences.remove(&id) {
                    self.animation
                        .sequences
                        .entry(id.clone())
                        .or_default()
                        .splice(index..index, frames);
                }
                for handle in &mut tracks.handles {
                    if handle.start == id {
                        handle.start = start.to_owned();
                    }
                }
                if let Some(initial) = tracks.transitions.remove(&id) {
                    let step = self
                        .animation
                        .transitions
                        .entry(start.to_owned())
                        .or_default();
                    // The pose recorder compares the slide after this edit. Give it
                    // the opening fill, including any overrides on key zero.
                    if let Some(patch) = initial.changes.get(&id) {
                        let target = Arc::make_mut(self.slides.get_mut(&id).unwrap());
                        let mut value = target.properties();
                        merge(&mut value, patch);
                        target.apply_properties(value)?;
                    }
                    for (key, patch) in initial.changes {
                        merge(step.changes.entry(key).or_default(), &patch);
                    }
                    step.connect.extend(initial.connect);
                    step.disconnect.extend(initial.disconnect);
                    step.morphs.extend(initial.morphs);
                }
            }
            self.animation.extend_tracks(tracks);
            self.prune_animation();
            self.validate_animation()?;
        }
        Ok(Change::ApplyTemplate)
    }
}
