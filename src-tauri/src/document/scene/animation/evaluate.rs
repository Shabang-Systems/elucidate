use super::super::Scene;
use super::{
    Animation,
    interpolate::{clip_runs, merge, mix, mix_rgb_paint},
};
use crate::document::viewport::Viewport;
use serde_json::{Value, json};
use std::{
    collections::{BTreeMap, HashMap},
    sync::Arc,
};

impl Scene {
    pub(crate) fn visible_slide(&self, v: Viewport, width: f64, height: f64) -> Option<String> {
        let span = |start: f64, len: f64, bound: f64| {
            ((start + len * v.zoom).min(bound) - start.max(0.)).max(0.)
        };
        self.order
            .iter()
            .filter_map(|id| {
                let s = &self.slides[id];
                let area = span(s.origin.x * v.zoom + v.x, s.width, width)
                    * span(s.origin.y * v.zoom + v.y, s.height, height);
                (area > 0.).then_some((area, id))
            })
            .max_by(|a, b| a.0.total_cmp(&b.0))
            .map(|(_, id)| id.clone())
    }

    #[cfg(test)]
    pub(crate) fn evaluate(
        &self,
        owner: &str,
        index: usize,
        progress: f64,
    ) -> Result<Self, &'static str> {
        self.evaluate_at(owner, index, progress, &HashMap::new())
    }

    pub(crate) fn evaluate_at(
        &self,
        owner: &str,
        index: usize,
        progress: f64,
        positions: &HashMap<String, String>,
    ) -> Result<Self, &'static str> {
        let mut scene = self.evaluate_local(owner, index, progress, positions)?;
        scene.inherit_visibility();
        Ok(scene)
    }

    pub(super) fn evaluate_local(
        &self,
        owner: &str,
        index: usize,
        progress: f64,
        positions: &HashMap<String, String>,
    ) -> Result<Self, &'static str> {
        self.animation.key(owner, index)?;
        if !progress.is_finite() {
            return Err("invalid_progress");
        }
        let mut scene = self.clone();
        let mut values = HashMap::new();
        let mut scopes = BTreeMap::new();
        let animated = |id: &str| {
            self.animation.sequences.contains_key(id) || self.animation.transitions.contains_key(id)
        };
        let mut clocks = HashMap::new();
        for (id, slide) in &self.slides {
            let at = if id == owner {
                index
            } else {
                self.animation.position(id, positions)
            };
            clocks.insert(id, at);
            if animated(id) {
                scopes.insert((0, id), (at, id == owner));
                values.insert(id.clone(), slide.properties());
            }
        }
        for (id, o) in &self.objects {
            let active = o.parent.as_deref() == Some(owner);
            let mut selected = active
                || self.has_ancestor(id, |p| self.objects[p].groups.iter().any(|g| g == owner));
            let mut relevant = selected || o.parent.as_deref().is_some_and(animated);
            for (i, group) in o.groups.iter().enumerate() {
                selected |= group == owner;
                if animated(group) {
                    let length = self.animation.sequences.get(group).map_or(0, Vec::len);
                    let clock = if selected {
                        index
                    } else {
                        o.parent
                            .as_ref()
                            .and_then(|id| clocks.get(id))
                            .copied()
                            .unwrap_or(0)
                    };
                    scopes.insert((i + 1, group), (clock.min(length), selected));
                    relevant = true;
                }
            }
            if relevant || selected {
                values.insert(id.clone(), o.properties());
            }
        }
        // The parent and active child groups start together on one elapsed clock.
        let span = scopes
            .iter()
            .filter(|(_, (at, selected))| *selected && *at == index)
            .filter_map(|((_, scope), _)| {
                self.animation
                    .transitions
                    .get(self.animation.key(scope, index).ok()?)
            })
            .map(|step| step.span())
            .fold(0., f64::max);
        for ((depth, scope), (at, selected)) in scopes {
            let t = if selected && at == index {
                progress
            } else {
                1.
            };
            if depth == 0 || scope == owner {
                self.animation.sample(scope, at, t, span, &mut values)?;
                continue;
            }
            // Nested coordinates are authored in slide space. Carry the parent's
            // translation through a child pose, even when both animate one axis.
            let mut local: HashMap<_, _> = values
                .keys()
                .filter_map(|id| {
                    let object = self.objects.get(id)?;
                    object
                        .groups
                        .contains(scope)
                        .then(|| (id.clone(), object.properties()))
                })
                .collect();
            self.animation.sample(scope, at, t, span, &mut local)?;
            for (id, value) in local {
                let object = &self.objects[&id];
                if let Some(mut patch) = super::interpolate::changes(&object.properties(), &value) {
                    let parent = values.get_mut(&id).unwrap();
                    for (axis, origin) in [("x", object.local.x), ("y", object.local.y)] {
                        if let (Some(pos), Some(offset)) =
                            (patch[axis].as_f64(), parent[axis].as_f64())
                        {
                            patch[axis] = json!(pos + offset - origin);
                        }
                    }
                    merge(parent, &patch);
                }
            }
        }
        for (id, value) in values {
            if let Some(slide) = scene.slides.get_mut(&id) {
                Arc::make_mut(slide).apply_properties(value)?;
            } else {
                let object = self.objects[&id].resolved(value, true)?;
                scene.objects.insert(id, Arc::new(object));
            }
        }
        scene.reflow()?;
        // Preserve each flex slot. Translate descendants once in parent-first order.
        let mut offsets = HashMap::new();
        for id in &scene.object_order {
            let item = &scene.objects[id];
            let [mut dx, mut dy] = item.playback.frame_offset.unwrap_or_default();
            if let Some(parent) = item.frame.as_ref().and_then(|frame| offsets.get(frame)) {
                let [px, py]: &[f64; 2] = parent;
                dx += px;
                dy += py;
            }
            if dx != 0. || dy != 0. {
                let item = Arc::make_mut(scene.objects.get_mut(id).unwrap());
                item.local.x += dx;
                item.local.y += dy;
                if !item.local.valid() {
                    return Err("invalid_position");
                }
                offsets.insert(id, [dx, dy]);
            }
        }
        Ok(scene)
    }

    pub(in crate::document) fn inherit_visibility(&mut self) {
        for id in &self.object_order {
            let o = &self.objects[id];
            if let Some(frame) = &o.frame {
                let parent = &self.objects[frame].playback;
                if !parent.show || parent.opacity != 1. {
                    let opacity = parent.opacity;
                    let show = parent.show;
                    let playback = &mut Arc::make_mut(self.objects.get_mut(id).unwrap()).playback;
                    playback.show &= show;
                    playback.opacity *= opacity;
                }
            }
        }
    }
}

impl Animation {
    pub(super) fn position(&self, owner: &str, positions: &HashMap<String, String>) -> usize {
        positions
            .get(owner)
            .and_then(|key| self.sequences.get(owner)?.iter().position(|f| &f.id == key))
            .map_or(0, |i| i + 1)
    }

    pub(super) fn key<'a>(&'a self, owner: &'a str, index: usize) -> Result<&'a str, &'static str> {
        if index == 0 {
            return Ok(owner);
        }
        self.sequences
            .get(owner)
            .and_then(|keys| keys.get(index - 1))
            .map(|k| k.id.as_str())
            .ok_or("unknown_keyframe")
    }

    fn sample(
        &self,
        owner: &str,
        index: usize,
        t: f64,
        span: f64,
        values: &mut HashMap<String, Value>,
    ) -> Result<(), &'static str> {
        let mut links = vec![];
        let mut widgets = std::collections::BTreeSet::new();
        let keys = self
            .sequences
            .get(owner)
            .map(Vec::as_slice)
            .unwrap_or_default();
        let mut births: HashMap<&str, Vec<&str>> = HashMap::new();
        for (id, key) in &self.introduced {
            if keys.iter().any(|k| &k.id == key)
                && let Some(value) = values.get_mut(id)
            {
                value["show"] = json!(false);
                births.entry(key).or_default().push(id);
            }
        }
        for n in 0..=index {
            let key = self.key(owner, n)?;
            let transition = self.transitions.get(key);
            let t = if n == index { t } else { 1. };
            // Partial cycles and independently reversing group orbits need
            // both poses even at rest. Later clicks inherit that sampled pose.
            let sample_end = t == 1.
                && transition.is_some_and(|step| {
                    step.changes.iter().any(|(id, patch)| {
                        ["timing", "rotationTiming", "emphasisTiming"].iter().any(|field| {
                            patch[*field]["cycles"].as_f64().is_some_and(|n| n.fract() != 0.)
                        }) || patch["timing"]["textSteps"]["fadeRange"].is_array()
                            || (patch.get("rotationTiming").is_some()
                                && (patch["rotationTiming"]["autoReverse"] == true
                                    || patch["timing"]["autoReverse"] == true)
                                && values.get(id).is_some_and(|v| v["groups"].get(0).is_some()))
                    })
                });
            let prev = (n > 0 && (t != 1. || sample_end)).then(|| values.clone());
            for id in births.get(key).into_iter().flatten() {
                values.get_mut(*id).unwrap()["show"] = json!(true);
            }
            if let Some(step) = transition {
                for (id, patch) in &step.changes {
                    if patch.get("widget").is_some() {
                        widgets.insert(id.clone());
                        let mut widget = patch.clone();
                        // Only locks shared by both poses constrain the incoming motion.
                        if n > 0 && t < 1.
                            && let Some(locks) = widget["locks"].as_object_mut()
                        {
                            locks.retain(|axis, _| {
                                values.get(id).is_some_and(|old| old["locks"][axis] == true)
                            });
                        }
                        values.insert(id.clone(), widget);
                        continue;
                    }
                    // A reversed track reaches its authored pose halfway through
                    // the cycle and leaves no delta for the next keyframe.
                    if let Some(target) = values.get_mut(id) {
                        if prev.is_none() && patch["timing"]["autoReverse"] == true {
                            if let Some(marker) = patch.get("emphasisTiming")
                                && marker["autoReverse"] != true
                            {
                                super::hue::apply(target, marker, 1.);
                            }
                            // Absolute motion paths may start away from the last pose.
                            super::motion::apply_offset(target, &patch["motion"], 0.);
                            if patch.get("rotationTiming").is_some()
                                && patch["rotationTiming"]["autoReverse"] != true
                            {
                                target["rotation"] = patch["rotation"].clone();
                            }
                            continue;
                        }
                        let restore = (prev.is_none()
                            && patch["rotationTiming"]["autoReverse"] == true)
                            .then(|| target["rotation"].clone());
                        merge(target, patch);
                        if prev.is_none() {
                            let marker = patch.get("emphasisTiming").unwrap_or(&patch["timing"]);
                            if marker["autoReverse"] != true {
                                super::hue::apply(target, marker, 1.);
                            }
                        }
                        if let Some(angle) = restore {
                            target["rotation"] = angle;
                        }
                        if let Some(fields) = target.as_object_mut() {
                            if patch.get("show").is_some() || patch.get("paragraphs").is_some() {
                                fields.remove("reveal");
                            }
                            fields.remove("timing");
                            fields.remove("rotationTiming");
                            fields.remove("emphasisTiming");
                            fields.remove("motion");
                        }
                    }
                }
                for morph in &step.morphs {
                    if morph.from == morph.to {
                        continue;
                    }
                    if !morph.copy
                        && let Some(v) = values.get_mut(&morph.from)
                    {
                        v["show"] = json!(false);
                    }
                    if !step
                        .changes
                        .get(&morph.to)
                        .is_some_and(|p| p["show"] == false)
                        && let Some(v) = values.get_mut(&morph.to)
                    {
                        v["show"] = json!(true);
                    }
                }
                step.update_links(&mut links);
            }
            // A later edit to the other end drives the same equality in reverse.
            let directed: Vec<_> = links.iter().map(|link| link.oriented(transition)).collect();
            let active: Vec<_> = directed.iter().collect();
            // A follower has no motion track of its own. Solving the destination
            // here would cut it to its final pose before the driver moves.
            if prev.is_none() || transition.is_some_and(|step| !step.connect.is_empty()) {
                super::widgets::solve(&widgets, values, &active, transition)?;
            }
            if let Some(prev) = prev {
                let centers = super::group_motion::centers(&prev, values, transition, t, span);
                for (id, value) in values.iter_mut() {
                    let Some(old) = prev.get(id) else { continue };
                    let change = transition.and_then(|step| step.changes.get(id));
                    let turn = transition
                        .filter(|_| change.is_some_and(|v| v.get("rotationTiming").is_some()))
                        .map(|step| step.track_progress(id, "rotationTiming", t, span));
                    let marker = change.and_then(|patch| patch.get("emphasisTiming"));
                    let phase = marker.and_then(|_| transition)
                        .map(|step| step.track_progress(id, "emphasisTiming", t, span));
                    let waiting = t < 1.
                        && transition.is_some_and(|step| t * span < step.link_offset(id, "timing"));
                    if (t < 1. && change.is_some_and(|patch| patch["unlinked"] == true))
                        || (waiting && turn.is_none() && phase.is_none())
                    {
                        value.clone_from(old);
                        continue;
                    }
                    let fraction = t;
                    let t = transition.map_or(t, |step| step.progress(id, t, span));
                    let t = change.map_or(t, |patch| super::motion::progress(&patch["motion"], t));
                    let mut sample = mix(old, value, t);
                    if let Some(patch) = change {
                        let timing = marker.unwrap_or(&patch["timing"]);
                        let progress = phase.unwrap_or(t);
                        if progress > 0. {
                            super::hue::apply(&mut sample, timing, progress);
                        }
                        // The hold spans repeat boundaries and the reversal peak.
                        if let Some(alpha) = timing["temporaryOpacity"].as_f64()
                            && let Some(step) = transition
                            && fraction > 0. && fraction < 1.
                        {
                            let field = if marker.is_some() { "emphasisTiming" } else { "timing" };
                            let local = fraction * span - step.link_offset(id, field);
                            if local >= 0. && step.link_duration(id, field) - local > 1e-9 {
                                let base = if timing["absoluteOpacity"] == true {
                                    1.
                                } else {
                                    old["opacity"].as_f64().unwrap_or(1.)
                                };
                                sample["opacity"] = json!(base * alpha);
                            }
                        }
                        // A split text fade holds the original word or letter clock
                        // through the following keyframe, including a style cut.
                        let steps = &patch["timing"]["textSteps"];
                        let partial_cycle = patch["timing"]["cycles"].as_f64().is_some_and(|n| n.fract() != 0.);
                        let show = patch["show"].as_bool();
                        if steps.is_object()
                            && patch["unlinked"] != true
                            && old["content"]["kind"] == "text"
                            && (steps["fadeRange"].is_array() || (partial_cycle && (show.is_none() || old["show"] != patch["show"])))
                            && (show.is_some() || patch["paragraphs"].is_array())
                            && (show == Some(false) || patch["appear"].as_str().unwrap_or("fade") == "fade")
                            && (show == Some(true) || patch["disappear"].as_str().unwrap_or("fade") == "fade")
                        {
                            let lo = steps["fadeRange"][0].as_f64().unwrap_or(0.);
                            let hi = steps["fadeRange"][1].as_f64().unwrap_or(1.);
                            let local = t.clamp(0., 1.);
                            let phase = lo * (1. - local) + hi * local;
                            let exiting = show == Some(false);
                            let visible = if exiting { 1. - phase } else { phase };
                            let partial = visible > 0. && visible < 1.;
                            if partial {
                                sample["reveal"] = json!({"effect":"fade","progress":visible,
                                    "exiting":exiting,"textSteps":steps});
                            } else {
                                sample.as_object_mut().unwrap().remove("reveal");
                            }
                            if show.is_some() {
                                sample["show"] = json!(visible > 0.);
                            } else if let Some(rows) = patch["paragraphs"].as_array() {
                                // A style cut inherits both endpoints, not just the sampled weights.
                                let prior = &old["reveal"]["rows"];
                                let from = if lo > 0. && prior[1] == patch["paragraphs"] {
                                    prior[0].clone()
                                } else if old["paragraphs"].is_array() {
                                    old["paragraphs"].clone()
                                } else {
                                    json!(vec![1.; rows.len()])
                                };
                                sample["paragraphs"] = mix(&from, &patch["paragraphs"], phase);
                                if partial {
                                    sample["reveal"]["rows"] = json!([from, rows]);
                                }
                            }
                        }
                        // Carry the sampled appearance through subsequent edits to geometry.
                        if let Some(show) = patch["show"].as_bool()
                            && old["show"] != show
                            && patch["unlinked"] != true
                            && patch["timing"]["textSteps"].is_null()
                            && partial_cycle
                        {
                            let effect = patch[if show { "appear" } else { "disappear" }].as_str().unwrap_or("fade");
                            let visible = (if show { t } else { 1. - t }).clamp(0., 1.);
                            sample["show"] = json!(visible > 0.);
                            if visible > 0. && visible < 1. && effect != "fade" {
                                sample["reveal"] = json!({"effect":effect,"progress":visible,"exiting":!show});
                            } else if visible > 0. {
                                sample["opacity"] = json!(sample["opacity"].as_f64().unwrap_or(1.) * visible);
                            }
                        }
                    }
                    if let Some(patch) = change
                        && t != 0. && t != 1.
                        && patch["style"]["typography"]["runs"].is_array()
                        && patch["timing"]["rgb"] != true
                        && patch["timing"]["textSteps"].is_null()
                        && old["content"]["text"] == value["content"]["text"]
                        && let Some(runs) = super::run_metrics::interpolate(&old["style"], &value["style"], t)
                    {
                        sample["style"]["typography"]["runs"] = runs;
                    } else if let Some(patch) = change
                        && t > 0.
                        && t < 1.
                    {
                        let steps = &patch["timing"]["textSteps"];
                        if patch["timing"]["rgb"] == true {
                            mix_rgb_paint(&old["style"], &patch["style"], &mut sample["style"], t, steps);
                        } else if let Some(offsets) = steps["offsets"].as_array()
                            && let Some(gap) = steps["interval"].as_f64()
                            && let Some(runs) = patch
                                .pointer("/style/typography/runs")
                                .filter(|v| v.is_array())
                        {
                            let count = ((t / gap + 1e-9).floor() as usize).saturating_add(1);
                            let backwards = steps["backwards"] == true;
                            let result = if count >= offsets.len() - 1 {
                                runs.clone()
                            } else {
                                let index = if backwards {
                                    offsets.len() - 1 - count
                                } else {
                                    count
                                };
                                let boundary = offsets[index].as_u64().unwrap_or_default();
                                let (left, right) = if backwards {
                                    (&old["style"], &patch["style"])
                                } else {
                                    (&patch["style"], &old["style"])
                                };
                                Value::Array(
                                    clip_runs(left, 0, boundary)
                                        .chain(clip_runs(right, boundary, u64::MAX))
                                        .collect(),
                                )
                            };
                            sample["style"]["typography"]["runs"] = result;
                        }
                    }
                    if widgets.contains(id) {
                        sample["locks"] = value["locks"].clone();
                    }
                    if (turn.is_some() || change.is_some_and(|p| p["timing"]["spin"] == true))
                        && let (Some(a), Some(b)) =
                            (old["rotation"].as_f64(), value["rotation"].as_f64())
                    {
                        sample["rotation"] = json!(a + turn.unwrap_or(t) * (b - a));
                    }
                    super::line::interpolate(old, value, t, &mut sample);
                    if let Some(p) = centers.get(id) {
                        sample["x"] = json!(p.x - sample["width"].as_f64().unwrap() / 2.);
                        sample["y"] = json!(p.y - sample["height"].as_f64().unwrap() / 2.);
                    }
                    *value = sample;
                    if !waiting && let Some(patch) = change {
                        super::motion::apply_offset(value, &patch["motion"], t);
                    }
                }
                let persistent: Vec<_> = active
                    .iter()
                    .copied()
                    .filter(|link| !transition.is_some_and(|step| step.connect.contains(link)))
                    .collect();
                super::widgets::solve(&widgets, values, &persistent, transition)?;
            }
        }
        for id in widgets {
            values.remove(&id);
        }
        Ok(())
    }
}
