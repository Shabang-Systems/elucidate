use super::{Animation, Keyframe};
use serde_json::{Value, json};
use std::collections::{BTreeMap, HashMap};
use uuid::Uuid;

impl Animation {
    // Older decks stored intermediate text runs on the incoming link.
    // Keep the original trigger and move the remaining switches onto the timeline.
    pub(in crate::document::scene) fn expand_style_keys(
        &mut self,
        positions: &mut HashMap<String, String>,
    ) -> bool {
        let mut changed = false;
        for (owner, frames) in &mut self.sequences {
            for index in (0..frames.len()).rev() {
                let id = &frames[index].id;
                let Some(step) = self.transitions.get_mut(id) else {
                    continue;
                };
                let mut switches = BTreeMap::new();
                for (object, patch) in &mut step.changes {
                    let Some(holds) = patch
                        .get_mut("timing")
                        .and_then(Value::as_object_mut)
                        .and_then(|clock| clock.remove("runHolds"))
                    else {
                        continue;
                    };
                    changed = true;
                    let Some(holds) = holds.as_array().filter(|h| !h.is_empty()) else {
                        continue;
                    };
                    let offset = patch["timing"]["offset"].as_f64().unwrap_or_default();
                    let duration = patch["timing"]["duration"]
                        .as_f64()
                        .unwrap_or(step.duration);
                    let runs = &mut patch["style"]["typography"]["runs"];
                    let final_runs = std::mem::replace(runs, holds[0]["runs"].clone());
                    patch["timing"] = json!({"ease":"cut"});
                    if offset > 0. {
                        patch["timing"]["offset"] = json!(offset);
                    }
                    for (i, hold) in holds.iter().enumerate() {
                        let time = offset + duration * hold["until"].as_f64().unwrap_or(1.);
                        let runs = holds
                            .get(i + 1)
                            .map(|next| &next["runs"])
                            .unwrap_or(&final_runs);
                        let changes = switches
                            .entry((time * 1e6).round() as u64)
                            .or_insert_with(HashMap::new);
                        changes.insert(object.clone(), json!({
                            "style":{"typography":{"runs":runs.as_array().cloned().unwrap_or_default()}},
                            "timing":{"ease":"cut"}
                        }));
                    }
                }
                if switches.is_empty() {
                    continue;
                }
                let mut elapsed = step.span();
                let mut keys = Vec::new();
                for (micros, changes) in switches {
                    let time = micros as f64 / 1e6;
                    let key = Keyframe {
                        id: Uuid::new_v4().to_string(),
                        automatic: true,
                        delay: (time - elapsed).max(0.),
                        ..Default::default()
                    };
                    self.transitions.entry(key.id.clone()).or_default().changes = changes;
                    keys.push(key);
                    elapsed = time.max(elapsed);
                }
                if positions.get(owner) == Some(id)
                    && let Some(last) = keys.last()
                {
                    positions.insert(owner.clone(), last.id.clone());
                }
                frames.splice(index + 1..index + 1, keys);
            }
        }
        changed
    }
}
