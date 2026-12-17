use serde_json::{Value, json};

struct Line {
    tail: [f64; 2],
    tip: [f64; 2],
    angle: f64,
    length: f64,
}

impl Line {
    fn read(item: &Value) -> Option<Self> {
        let content = item.get("content")?;
        if content["tool"] != "line" {
            return None;
        }
        let [a, b] = content["nodes"].as_array()?.as_slice() else {
            return None;
        };
        let point = |node: &Value| -> Option<[f64; 2]> {
            Some([
                item["x"].as_f64()? + node["x"].as_f64()? * item["width"].as_f64()?,
                item["y"].as_f64()? + node["y"].as_f64()? * item["height"].as_f64()?,
            ])
        };
        let tail = point(a)?;
        let tip = point(b)?;
        let dx = tip[0] - tail[0];
        let dy = tip[1] - tail[1];
        Some(Self {
            tail,
            tip,
            angle: dy.atan2(dx).to_degrees(),
            length: dx.hypot(dy),
        })
    }
}

// Normalized corners can swap in both axes. Interpolating them independently
// collapses the shaft at halfway, leaving a floating arrowhead.
pub(super) fn interpolate(start: &Value, end: &Value, t: f64, sample: &mut Value) {
    // Moving an unchanged shaft needs no refit, especially for subpixel lines.
    if t == 0.
        || t == 1.
        || (start["width"] == end["width"]
            && start["height"] == end["height"]
            && start["content"]["nodes"] == end["content"]["nodes"])
    {
        return;
    }
    let (Some(a), Some(b)) = (Line::read(start), Line::read(end)) else {
        return;
    };
    if a.tail == b.tail && a.tip == b.tip {
        return;
    }
    let angle = super::interpolate::mix_angle(a.angle, b.angle, t).to_radians();
    let length = (a.length + t * (b.length - a.length)).max(0.);
    for (i, (axis, size, direction)) in [("x", "width", angle.cos()), ("y", "height", angle.sin())]
        .into_iter()
        .enumerate()
    {
        let span = direction * length;
        let center = if a.tail == b.tail {
            a.tail[i] + span / 2.
        } else if a.tip == b.tip {
            a.tip[i] - span / 2.
        } else {
            ((a.tail[i] + a.tip[i]) * (1. - t) + (b.tail[i] + b.tip[i]) * t) / 2.
        };
        let extent = span.abs().max(1.);
        sample[axis] = json!(center - extent / 2.);
        sample[size] = json!(extent);
        let nodes = &mut sample["content"]["nodes"];
        nodes[0][axis] = json!(0.5 - span / (2. * extent));
        nodes[1][axis] = json!(0.5 + span / (2. * extent));
    }
}
