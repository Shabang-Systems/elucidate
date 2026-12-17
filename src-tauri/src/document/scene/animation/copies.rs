use super::Animation;
use std::collections::HashMap;
use uuid::Uuid;

impl Animation {
    // The outline and Alt-drag supply equivalent ID maps. External references stay shared.
    pub(in crate::document::scene) fn copy_transitions(
        &mut self,
        copies: &HashMap<String, String>,
    ) {
        let mut copies = copies.clone();
        let widgets: Vec<_> = copies
            .keys()
            .filter_map(|key| self.transitions.get(key))
            .flat_map(|t| {
                t.changes
                    .iter()
                    .filter(|(_, p)| p.get("widget").is_some())
                    .map(|(id, _)| id.clone())
            })
            .collect();
        for widget in widgets {
            copies
                .entry(widget)
                .or_insert_with(|| Uuid::new_v4().to_string());
        }
        let remap = |id: &mut String| {
            if let Some(copy) = copies.get(id) {
                id.clone_from(copy);
            }
        };
        let mut links = HashMap::new();
        for (source, id) in &copies {
            let Some(mut transition) = self.transitions.get(source).cloned() else {
                continue;
            };
            transition.changes = transition
                .changes
                .into_iter()
                .map(|(mut key, mut patch)| {
                    if patch.get("widget").is_some() {
                        for field in ["object", "a", "b"] {
                            if let Some(serde_json::Value::String(id)) = patch.get_mut(field) {
                                remap(id);
                            }
                        }
                    }
                    remap(&mut key);
                    (key, patch)
                })
                .collect();
            for morph in &mut transition.morphs {
                remap(&mut morph.from);
                remap(&mut morph.to);
            }
            for link in &mut transition.connect {
                remap(&mut link.source);
                remap(&mut link.target);
            }
            for key in transition
                .connect
                .iter_mut()
                .map(|c| &mut c.id)
                .chain(transition.disconnect.iter_mut())
            {
                *key = links
                    .entry(key.clone())
                    .or_insert_with(|| Uuid::new_v4().to_string())
                    .clone();
            }
            self.transitions.insert(id.clone(), transition);
        }
        let extra: Vec<_> = self
            .handles
            .iter()
            .filter(|h| copies.contains_key(&h.owner) && copies.contains_key(&h.object))
            .cloned()
            .map(|mut h| {
                h.id = Uuid::new_v4().to_string();
                remap(&mut h.owner);
                remap(&mut h.object);
                remap(&mut h.start);
                h
            })
            .collect();
        self.handles.extend(extra);
    }

    pub(in crate::document::scene) fn copy_sequences(
        &mut self,
        mut copies: HashMap<String, String>,
    ) {
        let mut keys = HashMap::new();
        for (source, id) in &copies {
            let Some(mut sequence) = self.sequences.get(source).cloned() else {
                continue;
            };
            for frame in &mut sequence {
                let key = Uuid::new_v4().to_string();
                keys.insert(frame.id.clone(), key.clone());
                frame.id = key;
            }
            self.sequences.insert(id.clone(), sequence);
        }
        copies.extend(keys);
        for (source, id) in &copies {
            if let Some(start) = self.introduced.get(source) {
                self.introduced
                    .insert(id.clone(), copies.get(start).unwrap_or(start).clone());
            }
        }
        self.copy_transitions(&copies);
    }
}
