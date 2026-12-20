use super::Transition;
use serde_json::Value;

fn cubic(a: f64, b: f64, u: f64) -> f64 {
    let v = 1. - u;
    3. * v * v * u * a + 3. * v * u * u * b + u * u * u
}

// Integral of the same smoothstep velocity used by the scrubber.
fn smooth_distance(time: f64, start: f64, end: f64) -> f64 {
    if time < start {
        let u = time / start;
        time * u * u * (1. - u / 2.)
    } else if 1. - time < end {
        1. - (start + end) / 2. - smooth_distance(1. - time, end, start)
    } else {
        time - start / 2.
    }
}

impl Transition {
    pub(super) fn link_duration(&self, id: &str, field: &str) -> f64 {
        let patch = self.changes.get(id).unwrap_or(&Value::Null);
        let timing = &patch[field];
        let ease = timing["ease"].as_str().unwrap_or(&self.ease);
        let visibility = patch.as_object().is_none_or(|fields| {
            fields
                .keys()
                .all(|key| matches!(key.as_str(), "show" | "opacity" | "paragraphs" | "timing"))
        });
        if patch["unlinked"] == true
            || ease == "cut"
            || (ease.is_empty() && visibility && !self.morphs.iter().any(|m| m.to == id))
        {
            return 0.;
        }
        timing["duration"].as_f64().unwrap_or(self.duration)
    }

    pub(super) fn link_offset(&self, id: &str, field: &str) -> f64 {
        self.changes
            .get(id)
            .and_then(|patch| {
                if patch["unlinked"] == true {
                    None
                } else {
                    patch[field]["offset"].as_f64()
                }
            })
            .unwrap_or_default()
    }

    pub(super) fn span(&self) -> f64 {
        self.changes
            .keys()
            .chain(self.morphs.iter().map(|m| &m.to))
            .flat_map(|id| {
                ["timing", "rotationTiming", "emphasisTiming"]
                    .into_iter()
                    .filter(move |field| {
                        *field == "timing"
                            || self.changes.get(id).is_some_and(|v| v.get(field).is_some())
                    })
                    .map(move |field| self.link_offset(id, field) + self.link_duration(id, field))
            })
            .fold(0., f64::max)
    }

    // Keep the cubic inversion and spring in sync with the interactive scrubber.
    pub(super) fn progress(&self, id: &str, t: f64, span: f64) -> f64 {
        self.track_progress(id, "timing", t, span)
    }

    pub(super) fn track_progress(&self, id: &str, field: &str, t: f64, span: f64) -> f64 {
        let patch = self.changes.get(id).unwrap_or(&Value::Null);
        let timing = &patch[field];
        let reverse = timing["autoReverse"] == true;
        let end = if reverse { 0. } else { 1. };
        if t <= 0. {
            return 0.;
        }
        let ease = timing["ease"].as_str().unwrap_or(&self.ease);
        let local = t * span - self.link_offset(id, field);
        if t < 1. && local < 0. {
            return 0.;
        }
        let duration = self.link_duration(id, field);
        if duration == 0. {
            return if t >= 1. || span > 0. { end } else { 0. };
        }
        let elapsed = if t >= 1. { 1. } else { (local / duration).min(1.) };
        let cycles = timing["cycles"].as_f64().unwrap_or(1.);
        if cycles - elapsed * cycles < 1e-12 && cycles.fract() == 0. {
            return end;
        }
        let phase = (elapsed * cycles).fract();
        if phase.min(1. - phase) < 1e-12 {
            return 0.;
        }
        if reverse && (phase - 0.5).abs() < 1e-12 {
            return 1.;
        }
        let t = if reverse {
            2. * phase.min(1. - phase)
        } else {
            phase
        };
        if t == 0. || t == 1. {
            return t;
        }
        let [x1, y1, x2, y2] = match ease {
            "" | "ease" if t == 0.5 => return t,
            "cut" => return 0.,
            "linear" => return t,
            "quadratic" => {
                return if t < 0.5 {
                    2. * t * t
                } else {
                    1. - 2. * (1. - t).powi(2)
                };
            }
            "glide" => {
                let travel = t * t * (9.88 + t * (1.983 - 0.14 * t));
                let remaining = (1. - t).powi(2) * (1. + t * (4.232 + 1.986 * t));
                return travel / (travel + remaining);
            }
            "smooth" => {
                // Integrate smoothstep velocity, normalizing the total travel to one.
                let a = timing["ramp"][0].as_f64().unwrap_or(0.5);
                let b = timing["ramp"][1].as_f64().unwrap_or(0.5);
                let Some(range) = timing.get("rampRange") else {
                    return smooth_distance(t, a, b) / (1. - (a + b) / 2.);
                };
                let lo = range[0].as_f64().unwrap_or(0.);
                let hi = range[1].as_f64().unwrap_or(1.);
                let distance = |u| {
                    if lo >= 1. - b {
                        -smooth_distance(1. - u, b, a)
                    } else {
                        smooth_distance(u, a, b)
                    }
                };
                let start = distance(lo);
                let span = distance(hi) - start;
                return if span > 0. {
                    (distance(lo + (hi - lo) * t) - start) / span
                } else {
                    t
                };
            }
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
