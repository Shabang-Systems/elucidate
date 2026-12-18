use super::{Transition, interpolate::merge};
use crate::document::scene::Scene;
use serde_json::json;
use std::collections::{BTreeMap, HashMap};

// Track held values independently while walking both timelines in order.
#[derive(Default)]
struct Held {
    x: Option<f64>,
    y: Option<f64>,
    show: Option<bool>,
}

impl Held {
    fn update(&mut self, patch: &serde_json::Value) {
        self.x = patch["x"].as_f64().or(self.x);
        self.y = patch["y"].as_f64().or(self.y);
        self.show = patch["show"].as_bool().or(self.show);
    }
}

impl Transition {
    // A merged interval has one fallback clock. Copy each source clock onto
    // the objects it controlled before combining the tracks.
    fn materialize_clock(&mut self) {
        for m in &self.morphs {
            self.changes.entry(m.to.clone()).or_insert(json!({}));
        }
        for (id, patch) in &mut self.changes {
            if patch.get("widget").is_some() {
                continue;
            }
            if patch.get("timing").is_some() {
                if patch["timing"].get("duration").is_none() {
                    patch["timing"]["duration"] = json!(self.duration);
                }
                continue;
            }
            let visibility = patch.as_object().is_some_and(|fields| {
                fields
                    .keys()
                    .all(|k| matches!(k.as_str(), "show" | "opacity" | "paragraphs"))
            });
            let ease = if !self.ease.is_empty() {
                self.ease.as_str()
            } else if visibility && !self.morphs.iter().any(|m| &m.to == id) {
                "cut"
            } else {
                "ease"
            };
            patch["timing"] = json!({"ease":ease,"duration":self.duration});
            if let Some(curve) = self.curve {
                patch["timing"]["curve"] = json!(curve);
            }
        }
    }
}

impl Scene {
    pub(in crate::document::scene) fn migrate_group_tracks(
        &mut self,
        positions: &mut HashMap<String, String>,
    ) -> Result<bool, &'static str> {
        let data = &mut self.animation;
        let mut tracks = BTreeMap::new();
        for id in &self.object_order {
            let object = &self.objects[id];
            for (depth, group) in object.groups.iter().enumerate() {
                if !data.sequences.contains_key(group)
                    && !data.transitions.contains_key(group)
                    && !data.handles.iter().any(|h| &h.owner == group)
                {
                    continue;
                }
                let slide = object.parent.as_ref().ok_or("group_without_slide")?;
                if tracks
                    .insert((depth, group), slide)
                    .is_some_and(|s| s != slide)
                {
                    return Err("group_across_slides");
                }
            }
        }
        if tracks.is_empty() {
            return Ok(false);
        }
        for ((_, group), slide) in tracks {
            let frames = data.sequences.remove(group).unwrap_or_default();
            let mut keys = HashMap::from([(group.clone(), slide.clone())]);
            if !frames.is_empty() {
                let dest = data.sequences.entry(slide.clone()).or_default();
                for (i, frame) in frames.into_iter().enumerate() {
                    if i == dest.len() {
                        dest.push(frame.clone());
                    }
                    keys.insert(frame.id, dest[i].id.clone());
                }
            }
            if let Some(key) = positions
                .remove(group)
                .and_then(|id| keys.get(&id).cloned())
            {
                positions.entry(slide.clone()).or_insert(key);
            }
            for start in data.introduced.values_mut() {
                if let Some(key) = keys.get(start) {
                    *start = key.clone();
                }
            }
            for handle in &mut data.handles {
                if &handle.owner == group {
                    handle.owner = slide.clone();
                    handle.start = keys
                        .get(&handle.start)
                        .ok_or("invalid_handle_start")?
                        .clone();
                }
            }
            let mut held = HashMap::<String, (Held, Held)>::new();
            let by_dest: HashMap<_, _> = keys.into_iter().map(|(a, b)| (b, a)).collect();
            for key in std::iter::once(slide).chain(
                data.sequences
                    .get(slide)
                    .into_iter()
                    .flatten()
                    .map(|f| &f.id),
            ) {
                let mut child = by_dest
                    .get(key)
                    .and_then(|id| data.transitions.remove(id))
                    .unwrap_or_default();
                if child == Transition::default()
                    && !data.transitions.contains_key(key)
                    && key == slide
                {
                    continue;
                }
                let target = data.transitions.entry(key.clone()).or_default();
                if !child.changes.is_empty() || !child.morphs.is_empty() {
                    child.materialize_clock();
                    target.materialize_clock();
                }
                for (id, patch) in &target.changes {
                    held.entry(id.clone()).or_default().0.update(patch);
                }
                for (id, patch) in child.changes {
                    held.entry(id.clone()).or_default().1.update(&patch);
                    merge(target.changes.entry(id).or_default(), &patch);
                }
                // Group positions were relative to the original artwork.
                // A hidden ancestor masks its descendants until shown again.
                for (id, patch) in &mut target.changes {
                    let Some(obj) = self.objects.get(id) else {
                        continue;
                    };
                    let (parent, local) = &held[id];
                    for (axis, origin, a, b) in [
                        ("x", obj.local.x, parent.x, local.x),
                        ("y", obj.local.y, parent.y, local.y),
                    ] {
                        if patch[axis].is_number()
                            && let (Some(a), Some(b)) = (a, b)
                        {
                            patch[axis] = json!(a + (b - origin));
                        }
                    }
                    if patch["show"].is_boolean() {
                        patch["show"] =
                            json!(parent.show.unwrap_or(true) && local.show.unwrap_or(true));
                    }
                }
                target.morphs.extend(child.morphs);
                target.connect.extend(child.connect);
                target.disconnect.extend(child.disconnect);
            }
        }
        self.validate_animation()?;
        Ok(true)
    }
}
