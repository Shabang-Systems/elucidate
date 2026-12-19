use super::super::style::valid_color;
use serde_json::Value;

// Keep lightness, saturation and alpha. A hue turn varies one RGB channel
// per sector between the original extrema.
fn rotate(value: &mut Value, degrees: f64) {
    let Some(color) = value.as_str().filter(|color| valid_color(color)) else {
        return;
    };
    let [r, g, b] = [1, 3, 5].map(|i| f64::from(u8::from_str_radix(&color[i..i + 2], 16).unwrap()));
    let low = r.min(g).min(b);
    let high = r.max(g).max(b);
    let range = high - low;
    if range == 0. {
        return;
    }
    let hue = if high == r {
        (g - b) / range
    } else if high == g {
        2. + (b - r) / range
    } else {
        4. + (r - g) / range
    };
    let [r, g, b] = [0., 4., 2.].map(|offset| {
        let phase = (hue + degrees / 60. + offset).rem_euclid(6.);
        let weight = ((phase - 3.).abs() - 1.).clamp(0., 1.);
        (low + range * weight).round() as u8
    });
    *value = Value::String(format!("#{r:02X}{g:02X}{b:02X}{}", &color[7..]));
}

pub(super) fn apply(target: &mut Value, timing: &Value, progress: f64) {
    let Some(hue) = timing["hue"].as_f64() else {
        return;
    };
    let turn = hue * progress;
    let Some(style) = target.get_mut("style") else {
        return;
    };
    for key in ["fill", "stroke"] {
        if let Some(value) = style.get_mut(key) {
            rotate(value, turn);
        }
    }
    if let Some(runs) = style
        .pointer_mut("/typography/runs")
        .and_then(Value::as_array_mut)
    {
        for run in runs {
            for key in ["fill", "stroke"] {
                if let Some(value) = run.get_mut(key) {
                    rotate(value, turn);
                }
            }
        }
    }
}
