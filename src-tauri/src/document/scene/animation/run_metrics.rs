use super::interpolate::{default_tracking, default_weight};
use serde_json::{Value, json};

const METRICS: [&str; 5] = ["size", "strokeWidth", "letterSpacing", "fontWeight", "fontWidth"];

fn defaults(style: &Value) -> [Value; 5] {
    let t = &style["typography"];
    let spacing = t
        .get("letterSpacing")
        .cloned()
        .unwrap_or_else(|| default_tracking(t));
    let weight = t.get("fontWeight").cloned().unwrap_or_else(|| default_weight(t));
    let width = t.get("fontWidth").cloned().unwrap_or_else(|| json!(100.));
    [t["size"].clone(), style["strokeWidth"].clone(), spacing, weight, width]
}

// Include the gap before a run so either endpoint can inherit from its box.
fn interval<'a>(runs: &mut &'a [Value], start: u64) -> (&'a Value, u64) {
    while let Some((first, rest)) = runs.split_first() {
        let end = first["end"].as_u64().unwrap_or_default();
        if end > start {
            let at = first["start"].as_u64().unwrap_or_default();
            return if at > start {
                (&Value::Null, at)
            } else {
                (first, end)
            };
        }
        *runs = rest;
    }
    (&Value::Null, u64::MAX)
}

pub(super) fn interpolate(before: &Value, after: &Value, p: f64) -> Option<Value> {
    let mut left = before["typography"]["runs"].as_array()?.as_slice();
    let mut right = after["typography"]["runs"].as_array()?.as_slice();
    if left == right
        || !left
            .iter()
            .chain(right)
            .any(|r| METRICS.iter().any(|key| r[*key].is_number()))
    {
        return None;
    }
    let a = defaults(before);
    let b = defaults(after);
    let mut result = Vec::new();
    let mut start = 0;
    loop {
        let (old, x_end) = interval(&mut left, start);
        let (next, y_end) = interval(&mut right, start);
        let end = x_end.min(y_end);
        if end == u64::MAX {
            return Some(Value::Array(result));
        }
        let mut part = old.clone();
        for (i, key) in METRICS.iter().enumerate() {
            if old[*key].is_null() && next[*key].is_null() {
                continue;
            }
            let x = old.get(*key).unwrap_or(&a[i]).as_f64()?;
            let y = next.get(*key).unwrap_or(&b[i]).as_f64()?;
            // A spring can overshoot. Only spacing can be negative.
            let value = x + (y - x) * p;
            part[*key] = json!(match *key {
                "size" => value.clamp(1., 1024.),
                "fontWeight" => value.clamp(1., 1000.),
                "fontWidth" => value.clamp(50., 200.),
                "strokeWidth" => value.clamp(0., 100.),
                _ => value,
            });
        }
        if part.is_object() {
            part["start"] = json!(start);
            part["end"] = json!(end);
            result.push(part);
        }
        start = end;
    }
}
