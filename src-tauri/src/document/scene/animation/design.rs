use super::{Animation, text_edit::TextEdit};
use serde_json::{Value, json};
use std::collections::HashMap;

impl Animation {
    // Apply the visible edit to the base and only the leaves already keyed.
    // Never copy a sampled pose (or its timing) into another frame.
    pub(super) fn rebase_design(
        &mut self,
        id: &str,
        mut base: Value,
        before: Value,
        after: Value,
    ) -> Value {
        if let Some(delta) = super::interpolate::changes(&before, &after) {
            let mut matching = HashMap::new();
            let wording = before.pointer("/content/text").and_then(Value::as_str);
            let original = base.pointer("/content/text").and_then(Value::as_str);
            let update_base = original == wording;
            let text = wording
                .zip(after.pointer("/content/text").and_then(Value::as_str))
                .filter(|(a, b)| a != b)
                .map(|(a, b)| TextEdit::new(a, b));
            let runs = "/style/typography/runs";
            let formatting = text.is_none() && wording.is_some() && delta.pointer(runs).is_some();
            if text.is_some() || formatting {
                // Later wording can be independently authored and can have its own builds.
                for (owner, frames) in &self.sequences {
                    let mut current = original;
                    for key in std::iter::once(owner).chain(frames.iter().map(|frame| &frame.id)) {
                        let Some(change) =
                            self.transitions.get(key).and_then(|t| t.changes.get(id))
                        else {
                            continue;
                        };
                        let target = change
                            .pointer("/content/text")
                            .and_then(Value::as_str)
                            .or(current);
                        matching.insert(key, target == wording);
                        if change.pointer("/timing/autoReverse") != Some(&Value::Bool(true)) {
                            current = target;
                        }
                    }
                }
            }
            let apply = |value: &mut Value, sparse: bool, matches: bool| {
                let shift =
                    delta.pointer(runs).is_none() || value.pointer(runs) != before.pointer(runs);
                rebase(
                    value,
                    &before,
                    &delta,
                    sparse,
                    "",
                    formatting || (text.is_some() && !matches),
                );
                if formatting && matches {
                    let from = before.pointer(runs).unwrap_or(&Value::Null);
                    let to = after.pointer(runs).unwrap_or(&Value::Null);
                    if let Some(typography) = value.pointer_mut("/style/typography").filter(|v| v.is_object())
                        && (!sparse || typography.get("runs").is_some())
                    {
                        rebase_runs(&mut typography["runs"], from, to);
                    }
                    if let Some(holds) = value.pointer_mut("/timing/runHolds").and_then(Value::as_array_mut) {
                        for hold in holds {
                            rebase_runs(&mut hold["runs"], from, to);
                        }
                    }
                } else if matches && let Some(edit) = &text {
                    edit.apply(value, shift);
                }
            };
            for (key, step) in &mut self.transitions {
                if let Some(patch) = step.changes.get_mut(id) {
                    let matches = (text.is_some() || formatting)
                        && matching.get(key).copied().unwrap_or_else(|| {
                            patch
                                .pointer("/content/text")
                                .and_then(Value::as_str)
                                .or(original)
                                == wording
                        });
                    apply(patch, true, matches);
                }
            }
            apply(&mut base, false, update_base);
        }
        base
    }
}

fn rebase(
    value: &mut Value,
    before: &Value,
    delta: &Value,
    sparse: bool,
    field: &str,
    skip_runs: bool,
) {
    if let Some(fields) = delta.as_object()
        && (before.is_object() || before.is_array())
    {
        for (key, change) in fields {
            if skip_runs && key == "runs" {
                continue;
            }
            let index = key.parse::<usize>().ok();
            let old = match index {
                Some(i) if before.is_array() => &before[i],
                _ => &before[key],
            };
            if value.is_array() {
                if let Some(item) = index.and_then(|i| value.get_mut(i)) {
                    rebase(item, old, change, sparse, key, skip_runs);
                }
            } else if value.is_object() && (!sparse || value.get(key).is_some()) {
                rebase(&mut value[key], old, change, sparse, key, skip_runs);
            }
        }
    } else if value == before {
        value.clone_from(delta);
    } else if let (Some(n), Some(a), Some(b)) = (value.as_f64(), before.as_f64(), delta.as_f64()) {
        let shifted = n + (b - a);
        *value = json!(match field {
            "width" | "height" => shifted.max(0.001),
            "opacity" | "offset" => shifted.clamp(0., 1.),
            "strokeWidth" | "oval" | "grayscale" | "blur" | "depth" | "shadowOriginX" | "shadowOriginY" =>
                shifted.clamp(0., 100.),
            "shadowSkewX" | "shadowSkewY" => shifted.clamp(-89.99999, 89.99999),
            "size" => shifted.clamp(1., 1024.),
            "bulletGap" => shifted.clamp(0., 1024.),
            "lineHeight" => shifted.clamp(50., 500.),
            "brightness" | "contrast" => shifted.clamp(-100., 100.),
            "radius" => shifted.clamp(0., 10000.),
            "ratio" => shifted.clamp(0., 99.),
            "start" => shifted.rem_euclid(360.),
            "sweep" =>
                if shifted < 0. {
                    shifted.clamp(-360., -1.)
                } else {
                    shifted.clamp(1., 360.)
                },
            _ => shifted,
        });
    }
}

// Style spans need not line up across poses. Partition by all three sets
// of boundaries and retain any independently animated marks.
fn rebase_runs(current: &mut Value, before: &Value, after: &Value) {
    let lists = [&*current, before, after].map(|v| v.as_array().map_or(&[][..], Vec::as_slice));
    let mut edges: Vec<_> = lists.iter().flat_map(|list| list.iter())
        .flat_map(|run| [run["start"].as_u64(), run["end"].as_u64()])
        .flatten().collect();
    edges.sort_unstable();
    edges.dedup();
    let mut result: Vec<Value> = Vec::new();
    for pair in edges.windows(2) {
        let (start, end) = (pair[0], pair[1]);
        let [mut marks, from, to] = lists.map(|list| {
            let i = list.partition_point(|r| r["end"].as_u64().unwrap_or_default() <= start);
            let mut fields = list.get(i)
                .filter(|r| r["start"].as_u64().is_some_and(|s| s <= start))
                .and_then(Value::as_object).cloned().unwrap_or_default();
            fields.remove("start");
            fields.remove("end");
            fields
        });
        for key in from.keys().chain(to.keys()) {
            if from.get(key) == to.get(key) || marks.get(key) != from.get(key) {
                continue;
            }
            if let Some(next) = to.get(key) {
                marks.insert(key.clone(), next.clone());
            } else {
                marks.remove(key);
            }
        }
        if marks.is_empty() {
            continue;
        }
        if let Some(last) = result.last_mut()
            && last["end"] == start
            && last.as_object().is_some_and(|o| o.len() == marks.len() + 2)
            && marks.iter().all(|(key, mark)| last[key] == *mark)
        {
            last["end"] = json!(end);
        } else {
            marks.insert("start".into(), json!(start));
            marks.insert("end".into(), json!(end));
            result.push(Value::Object(marks));
        }
    }
    *current = Value::Array(result);
}
