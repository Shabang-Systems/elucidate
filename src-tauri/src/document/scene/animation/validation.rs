use super::super::{Scene, style::{TextRun, valid_color}};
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
        animation.start = animation
            .start
            .take()
            .filter(|id| self.slides.contains_key(id));
        animation.ends.retain(|id| self.slides.contains_key(id));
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
        let artwork_in_scope = |id: &String, owner: &String| {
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
        let mut handles = HashSet::new();
        let mut measures = HashSet::new();
        for (key, step) in &animation.transitions {
            let Some(owner) = keys.get(key) else { continue };
            for (id, p) in &step.changes {
                if p["widget"] == "handle"
                    && p["object"]
                        .as_str()
                        .is_none_or(|o| artwork_in_scope(&o.to_owned(), owner))
                {
                    handles.insert((id.clone(), *owner));
                }
            }
        }
        for (key, step) in &animation.transitions {
            let Some(owner) = keys.get(key) else { continue };
            for (id, p) in &step.changes {
                if p["widget"] == "measure"
                    && ["a", "b"].iter().all(|k| {
                        p[*k]
                            .as_str()
                            .is_some_and(|h| handles.contains(&(h.to_owned(), *owner)))
                    })
                {
                    measures.insert((id.clone(), *owner));
                }
            }
        }
        let in_scope = |id: &String, owner: &String| {
            artwork_in_scope(id, owner)
                || handles.contains(&(id.clone(), owner))
                || measures.contains(&(id.clone(), owner))
        };
        animation
            .introduced
            .retain(|id, key| keys.get(key).is_some_and(|owner| in_scope(id, owner)));
        animation
            .handles
            .retain(|h| keys.get(&h.start) == Some(&&h.owner) && in_scope(&h.object, &h.owner));
        animation.end_delays.retain(|id, delay| {
            self.slides.contains_key(id) && delay.is_finite() && *delay >= 0.
        });
        animation.slide_links.retain(|_, link| {
            self.slides.contains_key(&link.from) && self.slides.contains_key(&link.to)
        });
        animation.transitions.retain(|key, step| {
            if let Some(link) = animation.slide_links.get(key) {
                step.morphs.retain(|m| {
                    artwork_in_scope(&m.from, &link.from) && artwork_in_scope(&m.to, &link.to)
                });
                step.changes.retain(|id, _| artwork_in_scope(id, &link.to));
                return true;
            }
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
                    let mut occupied = HashSet::new();
                    for link in &links {
                        if !occupied.insert((&link.target, link.target_property())) {
                            return Err("duplicate_attachment");
                        }
                    }
                }
            }
        }
        for (id, key) in &a.introduced {
            if !self.objects.contains_key(id) || !keys.contains(key) || owners.contains(key) {
                return Err("invalid_introduction");
            }
        }
        let mut routes = HashSet::new();
        for (id, link) in &a.slide_links {
            if Uuid::try_parse(id).is_err()
                || id.len() != 36
                || self.objects.contains_key(id)
                || !keys.insert(id.clone())
                || link.from == link.to
                || !routes.insert((&link.from, &link.to))
                || !a.transitions.contains_key(id)
                || !(0.0..=86400.).contains(&link.delay)
            {
                return Err("invalid_slide_link");
            }
        }
        let widgets: HashSet<_> = a
            .transitions
            .values()
            .flat_map(|step| {
                step.changes
                    .iter()
                    .filter(|(_, v)| v.get("widget").is_some())
                    .map(|(id, _)| id)
            })
            .collect();
        let mut pins = HashSet::new();
        for h in &a.handles {
            if !owners.contains(&h.owner)
                || !pins.insert((&h.owner, &h.object, &h.property))
                || !(widgets.contains(&h.object)
                    || self.objects.contains_key(&h.object)
                    || self.slides.contains_key(&h.object))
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
                || step.connect.iter().any(|c| {
                    (!exists(&c.source) && !widgets.contains(&c.source))
                        || (!exists(&c.target) && !widgets.contains(&c.target))
                        || c.factor.is_some_and(|f| !f.is_finite() || f == 0.)
                        || c.property.is_empty()
                })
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
                if widgets.contains(id) {
                    if Uuid::try_parse(id).is_err()
                        || exists(id)
                        || owners.contains(id)
                        || keys.contains(id)
                        || !patch["locks"].is_object()
                        || !patch["x"].is_number()
                        || !patch["y"].is_number()
                        || !match patch["widget"].as_str() {
                            Some("handle") => {
                                patch.get("object").is_none()
                                    || (patch["object"].is_string()
                                        && patch["u"].is_number()
                                        && patch["v"].is_number())
                            }
                            Some("measure") => {
                                patch["a"].is_string()
                                    && patch["b"].is_string()
                                    && patch["distance"].is_number()
                                    && patch["angle"].is_number()
                            }
                            _ => false,
                        }
                    {
                        return Err("invalid_widget");
                    }
                    continue;
                }
                if let Some(nodes) = patch["motion"].get("nodes")
                    && !super::motion::valid(nodes)
                {
                    return Err("invalid_motion_path");
                }
                for timing in ["timing", "rotationTiming", "emphasisTiming"]
                    .into_iter()
                    .filter_map(|field| patch.get(field))
                {
                    if !matches!(
                        timing["ease"].as_str(),
                        Some(
                            "cut"
                                | "ease"
                                | "ease-in"
                                | "ease-out"
                                | "linear"
                                | "quadratic"
                                | "glide"
                                | "smooth"
                                | "spring"
                                | "bezier"
                        )
                    ) || timing.get("spin").is_some_and(|v| !v.is_boolean())
                        || timing.get("hue").is_some_and(|v| {
                            !v.as_f64().is_some_and(|n| (-360.0..=360.).contains(&n))
                        })
                        || timing.get("runHolds").is_some_and(|value| {
                            let Some(holds) = value.as_array() else { return true };
                            let mut last = 0.;
                            for hold in holds {
                                let Some(until) = hold["until"].as_f64() else { return true };
                                let Ok(runs) = serde_json::from_value::<Vec<TextRun>>(hold["runs"].clone()) else { return true };
                                if until <= last || until > 1. || runs.iter().any(|r| r.start >= r.end)
                                    || runs.windows(2).any(|pair| pair[0].end > pair[1].start)
                                {
                                    return true;
                                }
                                last = until;
                            }
                            last != 1. || timing.get("textSteps").is_some()
                        })
                        || timing.get("textSteps").is_some_and(|steps| {
                            let Some(offsets) = steps["offsets"].as_array() else {
                                return true;
                            };
                            !matches!(steps["unit"].as_str(), Some("word" | "character"))
                                || steps.get("backwards").is_some_and(|v| !v.is_boolean())
                                || steps.get("fadeRange").is_some_and(|range| {
                                    !matches!(serde_json::from_value::<[f64; 2]>(range.clone()),
                                        Ok([lo,hi]) if 0. <= lo && lo < hi && hi <= 1.)
                                })
                                || offsets.len() < 3
                                || offsets.iter().any(|offset| offset.as_u64().is_none())
                                || offsets
                                    .windows(2)
                                    .any(|pair| pair[0].as_u64() >= pair[1].as_u64())
                                || !steps["interval"].as_f64().is_some_and(|gap| {
                                    gap > 0. && gap * (offsets.len() - 2) as f64 <= 1. + 1e-9
                                })
                        })
                        || timing.get("absoluteOpacity").is_some_and(|v| !v.is_boolean())
                        || timing.get("rgb").is_some_and(|v| !v.is_boolean())
                        || timing
                            .get("temporaryOpacity")
                            .is_some_and(|v| !v.as_f64().is_some_and(|n| (0.0..=1.).contains(&n)))
                        || timing.get("autoReverse").is_some_and(|v| !v.is_boolean())
                        || timing.get("offset").is_some_and(|v| {
                            !v.as_f64().is_some_and(|n| (0.0..=86400.).contains(&n))
                        })
                        || timing.get("cycles").is_some_and(|v| {
                            !v.as_f64().is_some_and(|n| n > 0.)
                        })
                        || timing.get("ramp").is_some_and(|r| {
                            !matches!(serde_json::from_value::<[f64; 2]>(r.clone()),
                                Ok([a,b]) if a >= 0. && b >= 0. && a + b <= 1.)
                        })
                        || timing.get("rampRange").is_some_and(|r| {
                            !matches!(serde_json::from_value::<[f64; 2]>(r.clone()),
                                Ok([lo,hi]) if 0. <= lo && lo < hi && hi <= 1.)
                        })
                        || timing.get("blinks").is_some_and(|v| {
                            !v.as_f64().is_some_and(|n| (0.0..=1000.0).contains(&n))
                        })
                        || timing.get("duration").is_some_and(|v| {
                            !v.as_f64().is_some_and(|d| (0.0..=86400.).contains(&d))
                        })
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
                            "gradient" => {
                                serde_json::from_value::<Option<super::super::style::Gradient>>(v.clone())
                                    .is_ok()
                            }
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
