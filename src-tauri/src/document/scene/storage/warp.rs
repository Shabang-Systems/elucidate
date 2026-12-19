// The disk form uses association lists so UUIDs never become Lisp symbols.
use super::{
    super::animation::{Handle, SlideEffect, SlideEffectKind, SlideLink, Transition},
    Document, Scene,
    outline::check_id,
    sexp,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{collections::HashMap, sync::Arc};

#[derive(PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Warp {
    version: u8,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    start: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    ends: Vec<String>,
    #[serde(default, rename = "endDelays", skip_serializing_if = "Vec::is_empty")]
    end_delays: Vec<(String, f64)>,
    transitions: Vec<(String, Entry)>,
    #[serde(default, rename = "slideLinks", skip_serializing_if = "Vec::is_empty")]
    slide_links: Vec<(String, Route)>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    handles: Vec<Handle>,
}

#[derive(PartialEq, Serialize, Deserialize)]
struct Route {
    #[serde(flatten)]
    link: SlideLink,
    #[serde(flatten)]
    entry: Entry,
}

#[derive(PartialEq, Deserialize)]
struct Entry {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    changes: Vec<(String, Value)>,
    #[serde(flatten)]
    fields: Transition,
}

impl Serialize for Entry {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let mut data = serde_json::to_value(&self.fields).map_err(serde::ser::Error::custom)?;
        data["changes"] = serde_json::to_value(&self.changes).map_err(serde::ser::Error::custom)?;
        if let Value::Object(fields) = &mut data {
            fields.retain(|_, v| !v.as_array().is_some_and(Vec::is_empty));
        }
        data.serialize(serializer)
    }
}

impl From<&Document> for Warp {
    fn from(doc: &Document) -> Self {
        let animation = &doc.scene.animation;
        let mut transitions = animation.transitions.clone();
        for frame in animation.sequences.values().flatten() {
            transitions.entry(frame.id.clone()).or_default();
        }
        // Geometry and lock intervals live in constraints.lisp. Record only
        // the authored differences on each subsequent keyframe.
        for keys in super::constraints::timelines(animation) {
            let mut previous = HashMap::<String, Value>::new();
            for key in keys {
                let Some(t) = transitions.get_mut(&key) else {
                    continue;
                };
                t.changes.retain(|id, patch| {
                    if patch.get("widget").is_none() {
                        return true;
                    }
                    let Some(old) = previous.insert(id.clone(), patch.clone()) else {
                        return false;
                    };
                    let fields = patch.as_object_mut().unwrap();
                    fields.retain(|k, v| {
                        matches!(k.as_str(), "x" | "y" | "angle" | "distance" | "timing")
                            && old.get(k) != Some(v)
                    });
                    !fields.is_empty()
                });
            }
        }
        let mut entries = Vec::new();
        let mut slide_links = Vec::new();
        for (id, mut fields) in transitions {
            let mut changes: Vec<_> = fields.changes.drain().collect();
            changes.sort_by(|a, b| a.0.cmp(&b.0));
            let entry = Entry { changes, fields };
            if let Some(link) = animation.slide_links.get(&id) {
                slide_links.push((
                    id,
                    Route {
                        link: link.clone(),
                        entry,
                    },
                ));
            } else {
                entries.push((id, entry));
            }
        }
        slide_links.sort_by(|a, b| a.0.cmp(&b.0));
        let mut end_delays: Vec<_> = animation.end_delays.clone().into_iter().collect();
        end_delays.sort_by(|a, b| a.0.cmp(&b.0));
        entries.sort_by(|a, b| a.0.cmp(&b.0));
        Self {
            version: 1,
            start: animation.start.clone(),
            ends: animation.ends.clone(),
            end_delays,
            transitions: entries,
            slide_links,
            handles: animation.handles.clone(),
        }
    }
}

impl Warp {
    pub fn read(raw: &str) -> Result<Self, String> {
        if raw.is_empty() {
            return Ok(Self {
                version: 1,
                start: None,
                ends: vec![],
                end_delays: vec![],
                transitions: vec![],
                slide_links: vec![],
                handles: vec![],
            });
        }
        let mut data: Self =
            sexp::decode(raw).map_err(|e| e.replacen("layout.lisp", "warp.lisp", 1))?;
        if data.version != 1 {
            return Err("warp.lisp: invalid version".into());
        }
        data.transitions.sort_by(|a, b| a.0.cmp(&b.0));
        data.slide_links.sort_by(|a, b| a.0.cmp(&b.0));
        for entry in data
            .transitions
            .iter_mut()
            .map(|(_, e)| e)
            .chain(data.slide_links.iter_mut().map(|(_, r)| &mut r.entry))
        {
            entry.changes.sort_by(|a, b| a.0.cmp(&b.0));
        }
        Ok(data)
    }

    pub fn source(&self) -> Result<String, String> {
        Ok(format!(
            ";;; warp.lisp --- Elucidate transitions  -*- mode: lisp; coding: utf-8 -*-\n;; Destination keyframe IDs come from slides.org. Times are in seconds.\n{}",
            sexp::encode(self)?
        ))
    }

    pub fn apply(
        &self,
        doc: &mut Document,
        copies: &[HashMap<String, String>],
        constraints: &super::Constraints,
    ) -> Result<(), String> {
        let scene: &mut Scene = Arc::make_mut(&mut doc.scene);
        let mut transitions = HashMap::new();
        scene.animation.start = self.start.clone();
        scene.animation.ends = self.ends.clone();
        scene.animation.end_delays = self.end_delays.iter().cloned().collect();
        scene.animation.slide_links = self
            .slide_links
            .iter()
            .map(|(id, route)| (id.clone(), route.link.clone()))
            .collect();
        for (id, entry) in self
            .transitions
            .iter()
            .map(|(id, e)| (id, e))
            .chain(self.slide_links.iter().map(|(id, r)| (id, &r.entry)))
        {
            check_id(id)?;
            let mut transition = entry.fields.clone();
            for (object, change) in &entry.changes {
                check_id(object)?;
                if transition
                    .changes
                    .insert(object.clone(), change.clone())
                    .is_some()
                {
                    return Err(format!("warp.lisp: duplicate change for {object}"));
                }
            }
            // Old files used one name for both image matching and the travel curve.
            // Leave the parsed Warp intact so the normal checked save rewrites it.
            if let Some(link) = scene.animation.slide_links.get_mut(id)
                && (transition.ease == "morph"
                    || transition
                        .changes
                        .get(&link.to)
                        .is_some_and(|c| c["timing"]["ease"] == "morph"))
            {
                link.effect = Some(SlideEffect {
                    kind: SlideEffectKind::Morph,
                    variant: None,
                    dir: None,
                    orient: None,
                    spokes: None,
                });
            }
            if transition.ease == "morph" {
                transition.ease = "glide".into();
            }
            for patch in transition.changes.values_mut() {
                for field in ["timing", "rotationTiming", "emphasisTiming"] {
                    if patch[field]["ease"] == "morph" {
                        patch[field]["ease"] = Value::from("glide");
                    }
                }
            }
            if transitions.insert(id.clone(), transition).is_some() {
                return Err(format!("warp.lisp: duplicate transition for {id}"));
            }
        }
        scene.animation.transitions = transitions;
        for (_, def) in &constraints.constraints {
            if scene.slides.contains_key(&def.from) {
                scene
                    .animation
                    .transitions
                    .entry(def.from.clone())
                    .or_default();
            }
        }
        constraints.apply(&mut scene.animation)?;
        scene.animation.handles = self.handles.clone();
        for batch in copies {
            let tracks = scene.animation.copied_transitions(batch);
            scene.animation.extend_tracks(tracks);
        }
        for frame in scene.animation.sequences.values().flatten() {
            scene
                .animation
                .transitions
                .entry(frame.id.clone())
                .or_default();
        }
        let sequences = scene.animation.sequences.len();
        let introductions = scene.animation.introduced.len();
        scene.prune_animation();
        if sequences != scene.animation.sequences.len() {
            return Err("slides.org: unknown keyframe OWNER".into());
        }
        if introductions != scene.animation.introduced.len() {
            return Err("slides.org: introduction outside its slide or group".into());
        }
        scene
            .validate_animation()
            .map_err(|e| format!("warp.lisp: {e}"))
    }
}
