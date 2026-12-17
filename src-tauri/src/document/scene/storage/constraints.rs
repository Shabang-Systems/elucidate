use super::{super::animation::Animation, Document, outline::check_id, sexp};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::collections::{BTreeMap, HashSet};

#[derive(Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub(super) struct Constraints {
    version: u8,
    pub constraints: Vec<(String, Definition)>,
}

#[derive(Serialize, Deserialize, PartialEq)]
pub(super) struct Definition {
    pub from: String,
    locks: Vec<Lock>,
    #[serde(flatten)]
    point: BTreeMap<String, Value>,
}

#[derive(Serialize, Deserialize, PartialEq)]
struct Lock {
    property: String,
    from: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    until: Option<String>,
}

// Visit the slide/group before its keyframes, even for static owners.
pub(super) fn timelines(a: &Animation) -> Vec<Vec<String>> {
    let frames: HashSet<_> = a.sequences.values().flatten().map(|f| &f.id).collect();
    a.sequences
        .keys()
        .chain(a.transitions.keys())
        .filter(|id| !frames.contains(id))
        .collect::<HashSet<_>>()
        .into_iter()
        .map(|id| {
            std::iter::once(id.clone())
                .chain(
                    a.sequences
                        .get(id)
                        .into_iter()
                        .flatten()
                        .map(|f| f.id.clone()),
                )
                .collect()
        })
        .collect()
}

impl From<&Document> for Constraints {
    fn from(doc: &Document) -> Self {
        let a = &doc.scene.animation;
        let mut entries = BTreeMap::new();
        for key in timelines(a).into_iter().flatten() {
            let Some(t) = a.transitions.get(&key) else {
                continue;
            };
            for (id, p) in &t.changes {
                if p.get("widget").is_none() {
                    continue;
                }
                let def = entries.entry(id.clone()).or_insert_with(|| Definition {
                    from: key.clone(),
                    locks: vec![],
                    point: p
                        .as_object()
                        .unwrap()
                        .iter()
                        .filter(|(k, _)| k.as_str() != "locks")
                        .map(|(k, v)| (k.clone(), v.clone()))
                        .collect(),
                });
                for property in ["x", "y", "distance", "angle"] {
                    let active = def
                        .locks
                        .iter_mut()
                        .find(|l| l.property == property && l.until.is_none());
                    match (active, p["locks"][property] == true) {
                        (None, true) => def.locks.push(Lock {
                            property: property.into(),
                            from: key.clone(),
                            until: None,
                        }),
                        (Some(lock), false) => lock.until = Some(key.clone()),
                        _ => {}
                    }
                }
            }
        }
        Self {
            version: 1,
            constraints: entries.into_iter().collect(),
        }
    }
}

impl Constraints {
    pub fn read(raw: &str) -> Result<Self, String> {
        if raw.is_empty() {
            return Ok(Self {
                version: 1,
                constraints: vec![],
            });
        }
        let mut data: Self =
            sexp::decode(raw).map_err(|e| e.replacen("layout.lisp", "constraints.lisp", 1))?;
        data.constraints.sort_by(|a, b| a.0.cmp(&b.0));
        if data.version != 1 || data.constraints.windows(2).any(|p| p[0].0 == p[1].0) {
            return Err("constraints.lisp: invalid version or duplicate ID".into());
        }
        Ok(data)
    }
    pub fn source(&self) -> Result<String, String> {
        Ok(format!(
            ";;; constraints.lisp --- Elucidate geometry  -*- mode: lisp; coding: utf-8 -*-\n{}",
            sexp::encode(self)?
        ))
    }
    pub fn apply(&self, a: &mut Animation) -> Result<(), String> {
        let timelines = timelines(a);
        for (id, def) in &self.constraints {
            check_id(id)?;
            let Some(keys) = timelines.iter().find(|keys| keys.contains(&def.from)) else {
                continue;
            };
            let mut value = json!(def.point);
            value["locks"] = json!({});
            for key in keys.iter().skip_while(|k| *k != &def.from) {
                let mut changed = key == &def.from;
                for lock in &def.locks {
                    if &lock.from == key || lock.until.as_ref() == Some(key) {
                        value["locks"][&lock.property] = json!(&lock.from == key);
                        changed = true;
                    }
                }
                let step = a.transitions.entry(key.clone()).or_default();
                if let Some(patch) = step.changes.get(id) {
                    let Some(fields) = patch.as_object() else {
                        return Err("warp.lisp: invalid constraint change".into());
                    };
                    for (k, v) in fields {
                        if !matches!(k.as_str(), "x" | "y" | "distance" | "angle" | "timing") {
                            return Err("warp.lisp: invalid constraint field".into());
                        }
                        value[k] = v.clone();
                    }
                    changed = true;
                }
                if changed {
                    step.changes.insert(id.clone(), value.clone());
                }
            }
        }
        Ok(())
    }
}
