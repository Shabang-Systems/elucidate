use super::Animation;
use serde_json::{Value, json};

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
            rebase(&mut base, &before, &delta, false, "");
            for step in self.transitions.values_mut() {
                if let Some(patch) = step.changes.get_mut(id) {
                    rebase(patch, &before, &delta, true, "");
                }
            }
        }
        base
    }
}

fn rebase(value: &mut Value, before: &Value, delta: &Value, sparse: bool, field: &str) {
    if let Some(fields) = delta.as_object()
        && (before.is_object() || before.is_array())
    {
        for (key, change) in fields {
            let index = key.parse::<usize>().ok();
            let old = match index {
                Some(i) if before.is_array() => &before[i],
                _ => &before[key],
            };
            if value.is_array() {
                if let Some(item) = index.and_then(|i| value.get_mut(i)) {
                    rebase(item, old, change, sparse, key);
                }
            } else if value.is_object() && (!sparse || value.get(key).is_some()) {
                rebase(&mut value[key], old, change, sparse, key);
            }
        }
    } else if value == before {
        value.clone_from(delta);
    } else if let (Some(n), Some(a), Some(b)) = (value.as_f64(), before.as_f64(), delta.as_f64()) {
        let shifted = n + (b - a);
        *value = json!(match field {
            "width" | "height" => shifted.max(0.001),
            "opacity" | "offset" => shifted.clamp(0., 1.),
            "strokeWidth" | "blur" | "depth" | "shadowOriginX" | "shadowOriginY" => shifted.clamp(0., 100.),
            "shadowSkewX" | "shadowSkewY" => shifted.clamp(-89.99999, 89.99999),
            "size" => shifted.clamp(1., 1024.),
            "bulletGap" => shifted.clamp(0., 1024.),
            "lineHeight" => shifted.clamp(50., 500.),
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
