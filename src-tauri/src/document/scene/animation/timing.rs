use super::Transition;
use serde_json::Value;

fn cubic(a: f64, b: f64, u: f64) -> f64 {
    let v = 1. - u;
    3. * v * v * u * a + 3. * v * u * u * b + u * u * u
}

impl Transition {
    // Keep the cubic inversion and spring in sync with the interactive scrubber.
    pub(super) fn progress(&self, id: &str, t: f64) -> f64 {
        if t >= 1. {
            return 1.;
        }
        if t <= 0. {
            return 0.;
        }
        let patch = self.changes.get(id).unwrap_or(&Value::Null);
        let timing = &patch["timing"];
        let ease = timing["ease"].as_str().unwrap_or(&self.ease);
        let visibility = patch.as_object().is_some_and(|fields| {
            fields
                .keys()
                .all(|key| matches!(key.as_str(), "show" | "opacity" | "paragraphs" | "timing"))
        });
        let [x1, y1, x2, y2] = match ease {
            "" if visibility && !self.morphs.iter().any(|m| m.to == id) => return 0.,
            "" | "ease" if t == 0.5 => return t,
            "cut" => return 0.,
            "linear" => return t,
            "spring" => return 1. - (-7. * t).exp() * (11. * t).cos(),
            "ease-in" => [0.42, 0., 1., 1.],
            "ease-out" => [0., 0., 0.58, 1.],
            "bezier" => serde_json::from_value(timing["curve"].clone())
                .ok()
                .or(self.curve)
                .unwrap_or([0.25, 0.1, 0.25, 1.]),
            _ => [0.42, 0., 0.58, 1.],
        };
        let (mut lo, mut hi) = (0., 1.);
        for _ in 0..18 {
            let u = (lo + hi) * 0.5;
            if cubic(x1, x2, u) < t {
                lo = u;
            } else {
                hi = u;
            }
        }
        cubic(y1, y2, (lo + hi) * 0.5)
    }
}
