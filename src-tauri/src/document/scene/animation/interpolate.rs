use super::super::style::valid_color;
use serde_json::{Value, json};

// Oklab's Cartesian components interpolate hue without a detour through gray.
fn lab(color: &str) -> [f64; 3] {
    let rgb = [1, 3, 5].map(|i| {
        let x = f64::from(u8::from_str_radix(&color[i..i + 2], 16).unwrap()) / 255.;
        if x <= 0.04045 {
            x / 12.92
        } else {
            ((x + 0.055) / 1.055).powf(2.4)
        }
    });
    let [l, m, s] = [
        [0.41222147, 0.53633254, 0.05144599],
        [0.21190350, 0.68069955, 0.10739696],
        [0.08830246, 0.28171884, 0.62997870],
    ]
    .map(|row| dot(row, rgb).cbrt());
    [
        0.21045426 * l + 0.79361779 * m - 0.00407205 * s,
        1.9779985 * l - 2.4285922 * m + 0.4505937 * s,
        0.02590404 * l + 0.78277177 * m - 0.80867577 * s,
    ]
}
fn dot(a: [f64; 3], b: [f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

pub(super) fn mix_angle(from: f64, to: f64, t: f64) -> f64 {
    let delta = (to - from) % 360.;
    let turn = if delta.abs() > 180. {
        delta - delta.signum() * 360.
    } else {
        delta
    };
    from + turn * t
}

// Return the end of this paint segment and its fraction of the link.
pub(super) fn step_progress(steps: &Value, start: u64, end: u64, t: f64) -> (u64, f64) {
    let Some(offsets) = steps["offsets"].as_array() else {
        return (end, t);
    };
    let i = offsets.partition_point(|v| v.as_u64().unwrap_or_default() <= start);
    let Some(next) = offsets.get(i).and_then(Value::as_u64) else {
        return (end, t);
    };
    if i == 0 {
        return (next.min(end), t);
    }
    let gap = steps["interval"].as_f64().unwrap_or_default();
    let last = offsets.len() - 2;
    let unit = if steps["backwards"] == true {
        last - (i - 1)
    } else {
        i - 1
    };
    let start = unit as f64 * gap;
    let span = 1. - last as f64 * gap;
    // Both ink endpoints already include the opacity at their keyframe.
    let lo = steps["fadeRange"][0].as_f64().unwrap_or(0.);
    let hi = steps["fadeRange"][1].as_f64().unwrap_or(1.);
    let from = start.max(lo);
    let to = (start + span).min(hi);
    let time = lo + (hi - lo) * t;
    let phase = if to - from <= 1e-9 {
        if time >= start { 1. } else { 0. }
    } else {
        ((time - from) / (to - from)).clamp(0., 1.)
    };
    (next.min(end), phase)
}

// DrawingML RGB tracks interpolate encoded channels, unlike ordinary Oklab edits.
// A build can split a run into several pieces. Locate its prior paint by
// UTF-16 offset, falling back to the text box in an unformatted gap.
pub(super) fn mix_rgb_paint(
    style: &Value,
    target: &Value,
    sample: &mut Value,
    t: f64,
    steps: &Value,
) {
    let prior = sample["start"].as_u64().and_then(|offset| {
        let runs = style.pointer("/typography/runs")?.as_array()?;
        let index = runs.partition_point(|run| run["end"].as_u64().unwrap_or(0) <= offset);
        let run = runs.get(index)?;
        let start = run["start"].as_u64()?;
        // A single destination range can span several original colors.
        let boundary = if start > offset {
            start
        } else {
            run["end"].as_u64()?
        };
        if sample["end"].as_u64().is_some_and(|end| boundary < end) {
            sample["end"] = json!(boundary);
        }
        (start <= offset).then_some(run)
    });
    for field in ["fill", "stroke"] {
        let source = prior
            .and_then(|run| run.get(field))
            .unwrap_or(&style[field]);
        if let Some(color) = mix_rgb(source, &target[field], t) {
            sample[field] = color;
        }
    }
    if let Some(runs) = target.pointer("/typography/runs").and_then(Value::as_array) {
        let mut colors = Vec::with_capacity(runs.len());
        for run in runs {
            let mut start = run["start"].as_u64().unwrap_or_default();
            let end = run["end"].as_u64().unwrap_or_default();
            while start < end {
                let (next, phase) = step_progress(steps, start, end, t);
                let mut color = run.clone();
                color["start"] = json!(start);
                color["end"] = json!(next);
                mix_rgb_paint(style, run, &mut color, phase, steps);
                start = color["end"].as_u64().unwrap_or(next);
                colors.push(color);
            }
        }
        sample["typography"]["runs"] = Value::Array(colors);
    }
}

// CSS color-mix uses premultiplied channels in both sRGB and Oklab.
// Transparent ink must not tint the visible end of a fade.
fn paint_weights(a: &str, b: &str, t: f64) -> (f64, Option<u8>) {
    if a.len() == 7 && b.len() == 7 {
        return (t, None);
    }
    let alpha = |s: &str| {
        s.get(7..9)
            .map_or(255., |v| f64::from(u8::from_str_radix(v, 16).unwrap()))
    };
    let left = alpha(a) * (1. - t);
    let right = alpha(b) * t;
    let opacity = left + right;
    let weight = if opacity > 0. { right / opacity } else { t };
    (weight, Some(opacity.round() as u8))
}

fn mix_rgb(start: &Value, end: &Value, t: f64) -> Option<Value> {
    let (a, b) = (start.as_str()?, end.as_str()?);
    if !valid_color(a) || !valid_color(b) {
        return None;
    }
    let (weight, alpha) = paint_weights(a, b, t);
    let [r, g, b] = [1, 3, 5].map(|i| {
        let channel = |s: &str| f64::from(u8::from_str_radix(&s[i..i + 2], 16).unwrap());
        (channel(a) * (1. - weight) + channel(b) * weight).round() as u8
    });
    let mut color = format!("#{r:02X}{g:02X}{b:02X}");
    if let Some(alpha) = alpha {
        color.push_str(&format!("{alpha:02X}"));
    }
    Some(json!(color))
}

pub(super) fn default_weight(typography: &Value) -> Value {
    if matches!(typography["face"].as_str(), Some("bold" | "boldItalic")) {
        json!(700.)
    } else {
        json!(400.)
    }
}

pub(super) fn default_tracking(typography: &Value) -> Value {
    if typography["font"] == "Arial" {
        json!(typography["size"].as_f64().unwrap_or(48.) / 80.)
    } else {
        json!(0.)
    }
}

pub(super) fn mix(start: &Value, end: &Value, t: f64) -> Value {
    if t == 0. || start == end {
        return start.clone();
    }
    if t == 1. {
        return end.clone();
    }
    match (start, end) {
        (Value::Number(a), Value::Number(b)) => {
            json!(a.as_f64().unwrap() * (1. - t) + b.as_f64().unwrap() * t)
        }
        (Value::String(a), Value::String(b)) if valid_color(a) && valid_color(b) => {
            let (t, alpha) = paint_weights(a, b, t);
            let from = lab(a);
            let to = lab(b);
            let [l, m, s] = [
                [1., 0.39633778, 0.21580376],
                [1., -0.10556135, -0.06385417],
                [1., -0.08948418, -1.29148555],
            ]
            .map(|row| (dot(row, from) * (1. - t) + dot(row, to) * t).powi(3));
            let [r, g, b8] = [
                [4.07674166, -3.30771159, 0.23096993],
                [-1.268438, 2.6097574, -0.3413194],
                [-0.00419609, -0.70341861, 1.7076147],
            ]
            .map(|row| {
                let x = dot(row, [l, m, s]).clamp(0., 1.);
                ((if x <= 0.0031308 {
                    12.92 * x
                } else {
                    1.055 * x.powf(1. / 2.4) - 0.055
                }) * 255.)
                    .round() as u8
            });
            let mut color = format!("#{r:02X}{g:02X}{b8:02X}");
            if let Some(alpha) = alpha {
                color.push_str(&format!("{alpha:02X}"));
            }
            Value::String(color)
        }
        (Value::Object(a), Value::Object(b)) => {
            let mut result = a.clone();
            // Missing control vectors mean a corner, or a reflected tangent
            // for incoming controls. Both are valid interpolation endpoints.
            for control in ["handle", "incoming"] {
                if !a.contains_key(control) && !b.contains_key(control) {
                    continue;
                }
                let vector = |node: &serde_json::Map<String, Value>| {
                    if let Some(v) = node.get(control).filter(|v| v.is_object()) {
                        return v.clone();
                    }
                    if control == "incoming"
                        && let Some(out) = node.get("handle")
                    {
                        return json!({"x": -out["x"].as_f64().unwrap_or_default(),"y": -out["y"].as_f64().unwrap_or_default()});
                    }
                    json!({"x":0.,"y":0.})
                };
                result.insert(control.into(), mix(&vector(a), &vector(b), t));
            }
            for (k, v) in b {
                if matches!(k.as_str(), "text" | "runs" | "handle" | "incoming") {
                    continue;
                }
                if let Some(old) = a.get(k) {
                    if matches!(k.as_str(), "crop" | "tile" | "shear" | "gradient") {
                        result.insert(k.clone(), mix(old, v, t.clamp(0., 1.)));
                    } else if k == "nodes"
                        && start["kind"] == "path"
                        && start["closed"] == end["closed"]
                        && let Some(nodes) = super::contour::mix(old, v, start["closed"] == true, t)
                    {
                        result.insert(k.clone(), nodes);
                    } else if (k == "rotation"
                        || (k == "angle" && start["widget"] == "measure")
                        || (k == "start" && a.contains_key("sweep")))
                        && let (Some(from), Some(to)) = (old.as_f64(), v.as_f64())
                    {
                        let angle = mix_angle(from, to, t);
                        result.insert(
                            k.clone(),
                            json!(if k == "start" {
                                angle.rem_euclid(360.)
                            } else {
                                angle
                            }),
                        );
                    } else {
                        result.insert(k.clone(), mix(old, v, t));
                    }
                } else if k == "shear" {
                    result.insert(k.clone(), mix(&json!(0.), v, t.clamp(0., 1.)));
                } else if k == "crop" {
                    result.insert(k.clone(), mix(&json!([0., 0., 0., 0.]), v, t.clamp(0., 1.)));
                } else if k == "fontWidth" {
                    result.insert(k.clone(), mix(&json!(100.), v, t));
                } else if k == "fontWeight" {
                    result.insert(k.clone(), mix(&default_weight(start), v, t));
                } else if k == "letterSpacing" {
                    result.insert(k.clone(), mix(&default_tracking(start), v, t));
                } else if k == "frameOffset" {
                    result.insert(k.clone(), mix(&json!([0., 0.]), v, t));
                } else if k == "stretch" {
                    result.insert(k.clone(), mix(&json!([1., 1.]), v, t));
                } else if k == "paragraphs"
                    && let Some(weights) = v.as_array()
                {
                    result.insert(k.clone(), mix(&json!(vec![1.; weights.len()]), v, t));
                }
            }
            Value::Object(result)
        }
        (Value::Array(a), Value::Array(b)) if a.len() == b.len() => {
            Value::Array(a.iter().zip(b).map(|(x, y)| mix(x, y, t)).collect())
        }
        _ => start.clone(),
    }
}

pub(in crate::document::scene) fn merge(base: &mut Value, patch: &Value) {
    if let (Some(items), Some(fields)) = (base.as_array_mut(), patch.as_object()) {
        for (index, value) in fields {
            if let Some(item) = index.parse::<usize>().ok().and_then(|i| items.get_mut(i)) {
                merge(item, value);
            }
        }
    } else if let (Some(map), Some(fields)) = (base.as_object_mut(), patch.as_object()) {
        for (field, value) in fields {
            // A complete ramp replaces the prior geometry. Keep accepting
            // sparse edits to individual stops in hand-authored tracks.
            if field == "gradient" && value["kind"].is_string() && value["color"].is_string() {
                map.insert(field.clone(), value.clone());
            } else {
                merge(map.entry(field).or_insert(Value::Null), value);
            }
        }
    } else {
        *base = patch.clone();
    }
}

pub(in crate::document::scene) fn changes(base: &Value, edited: &Value) -> Option<Value> {
    if base == edited {
        return None;
    }
    if let (Some(from), Some(to)) = (base.as_array(), edited.as_array())
        && from.len() == to.len()
    {
        let patch = from
            .iter()
            .zip(to)
            .enumerate()
            .filter_map(|(i, (a, b))| changes(a, b).map(|v| (i.to_string(), v)))
            .collect();
        return Some(Value::Object(patch));
    }
    if let (Some(from), Some(to)) = (base.as_object(), edited.as_object()) {
        let mut patch = serde_json::Map::new();
        for (field, value) in to {
            if field == "runs" && base[field] != *value {
                patch.insert(field.clone(), value.clone());
            } else if let Some(diff) = changes(&base[field], value) {
                patch.insert(field.clone(), diff);
            }
        }
        for field in from.keys().filter(|k| !to.contains_key(*k)) {
            patch.insert(field.clone(), Value::Null);
        }
        return (!patch.is_empty()).then_some(Value::Object(patch));
    }
    Some(edited.clone())
}

pub(super) fn clip_runs(style: &Value, start: u64, end: u64) -> impl Iterator<Item = Value> + '_ {
    style
        .pointer("/typography/runs")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(move |run| {
            let a = start.max(run["start"].as_u64()?);
            let b = end.min(run["end"].as_u64()?);
            if a >= b {
                return None;
            }
            let mut part = run.clone();
            part["start"] = json!(a);
            part["end"] = json!(b);
            Some(part)
        })
}
