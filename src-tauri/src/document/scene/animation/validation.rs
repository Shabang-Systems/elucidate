use super::super::{Scene, style::valid_color};
use super::{Connection, interpolate::merge};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

impl Scene {
    fn animation_owners(&self) -> HashSet<String> {
        self.slides
            .keys()
            .chain(self.objects.values().flat_map(|o| o.groups.iter()))
            .cloned()
            .collect()
    }

    pub(in crate::document::scene) fn prune_animation(&mut self) {
        let owners = self.animation_owners();
        let animation = &mut self.animation;
        animation
            .sequences
            .retain(|owner, _| owners.contains(owner));
        let mut keys: HashMap<_, _> = owners.iter().map(|owner| (owner, owner)).collect();
        for (owner, frames) in &animation.sequences {
            for frame in frames {
                keys.insert(&frame.id, owner);
            }
        }
        // Moving objects between slides must also detach them from the old
        // timeline. A frame's group membership applies to its descendants.
        let in_scope = |id: &String, owner: &String| {
            if id == owner {
                return true;
            }
            let mut cursor = self.objects.get(id);
            while let Some(object) = cursor {
                if object.parent.as_ref() == Some(owner) || object.groups.contains(owner) {
                    return true;
                }
                cursor = object
                    .frame
                    .as_ref()
                    .and_then(|frame| self.objects.get(frame));
            }
            false
        };
        animation
            .introduced
            .retain(|id, key| keys.get(key).is_some_and(|owner| in_scope(id, owner)));
        animation
            .handles
            .retain(|h| keys.get(&h.start) == Some(&&h.owner) && in_scope(&h.object, &h.owner));
        animation.transitions.retain(|key, step| {
            let Some(owner) = keys.get(key) else {
                return false;
            };
            step.changes.retain(|id, _| in_scope(id, owner));
            step.morphs
                .retain(|m| in_scope(&m.from, owner) && in_scope(&m.to, owner));
            step.connect
                .retain(|l| in_scope(&l.source, owner) && in_scope(&l.target, owner));
            true
        });
    }

    pub(in crate::document::scene) fn validate_animation(&self) -> Result<(), &'static str> {
        let owners = self.animation_owners();
        let mut keys = owners.clone();
        let a = &self.animation;
        for owner in &owners {
            let frames = a
                .sequences
                .get(owner)
                .map(Vec::as_slice)
                .unwrap_or_default();
            for frame in frames {
                if frame.id.len() != 36
                    || Uuid::try_parse(&frame.id).is_err()
                    || self.objects.contains_key(&frame.id)
                    || !keys.insert(frame.id.clone())
                    || !(0.0..=86400.).contains(&frame.delay)
                    || frame.name.contains(['\r', '\n'])
                {
                    return Err("invalid_keyframe");
                }
            }
            let mut links = vec![];
            for key in std::iter::once(owner).chain(frames.iter().map(|k| &k.id)) {
                if let Some(step) = a.transitions.get(key) {
                    step.update_links(&mut links);
                    Connection::solve(&links, &mut HashMap::new())?;
                }
            }
        }
        for (id, key) in &a.introduced {
            if !self.objects.contains_key(id) || !keys.contains(key) || owners.contains(key) {
                return Err("invalid_introduction");
            }
        }
        for h in &a.handles {
            if !owners.contains(&h.owner)
                || !(self.objects.contains_key(&h.object) || self.slides.contains_key(&h.object))
                || !keys.contains(&h.start)
            {
                return Err("invalid_handle");
            }
        }
        let exists = |id: &String| self.objects.contains_key(id) || self.slides.contains_key(id);
        for (key, step) in &a.transitions {
            if !keys.contains(key)
                || !(0.0..=86400.).contains(&step.duration)
                || step
                    .morphs
                    .iter()
                    .any(|m| !exists(&m.from) || !exists(&m.to))
                || step
                    .connect
                    .iter()
                    .any(|c| !exists(&c.source) || !exists(&c.target) || c.property.is_empty())
            {
                return Err("invalid_transition");
            }
            for c in &step.connect {
                for field in [
                    &c.property,
                    c.target_property.as_ref().unwrap_or(&c.property),
                ] {
                    let head = field.split('.').next().unwrap_or_default();
                    if matches!(head, "parent" | "groups" | "frame" | "id" | "children")
                        || field == "content.kind"
                        || field.contains(['/', '~'])
                    {
                        return Err("invalid_link");
                    }
                }
            }
            for (id, patch) in &step.changes {
                if let Some(nodes) = patch["motion"].get("nodes")
                    && !super::motion::valid(nodes)
                {
                    return Err("invalid_motion_path");
                }
                if let Some(timing) = patch.get("timing") {
                    if !matches!(
                        timing["ease"].as_str(),
                        Some(
                            "cut"
                                | "ease"
                                | "ease-in"
                                | "ease-out"
                                | "linear"
                                | "spring"
                                | "bezier"
                        )
                    ) || timing
                        .get("duration")
                        .is_some_and(|v| !v.as_f64().is_some_and(|d| (0.0..=86400.).contains(&d)))
                        || timing
                            .get("curve")
                            .is_some_and(|v| serde_json::from_value::<[f64; 4]>(v.clone()).is_err())
                    {
                        return Err("invalid_easing");
                    }
                }
                if self.slides.contains_key(id) {
                    if !patch.as_object().is_some_and(|fields| {
                        fields.iter().all(|(key, v)| match key.as_str() {
                            "timing" => true,
                            "background" => v.as_str().is_some_and(valid_color),
                            "opacity" => v.as_f64().is_some_and(|n| (0.0..=1.0).contains(&n)),
                            _ => false,
                        })
                    }) {
                        return Err("invalid_background");
                    }
                    continue;
                }
                let object = self.objects.get(id).ok_or("unknown_object")?;
                let mut value = object.properties();
                merge(&mut value, patch);
                object.resolved(value, false)?;
            }
        }
        Ok(())
    }
}
