use super::super::Scene;
use super::Transition;

fn cubic(a: f64, b: f64, u: f64) -> f64 {
    let v = 1. - u;
    3. * v * v * u * a + 3. * v * u * u * b + u * u * u
}

impl Transition {
    // Keep the cubic inversion and spring in sync with the interactive scrubber.
    pub(crate) fn eased(&self, t: f64) -> f64 {
        if t >= 1. {
            return 1.;
        }
        if t <= 0. {
            return 0.;
        }
        let [x1, y1, x2, y2] = match self.ease.as_str() {
            "cut" => return 0.,
            "linear" => return t,
            "spring" => return 1. - (-7. * t).exp() * (11. * t).cos(),
            "ease-in" => [0.42, 0., 1., 1.],
            "ease-out" => [0., 0., 0.58, 1.],
            "bezier" => self.curve.unwrap_or([0.25, 0.1, 0.25, 1.]),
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

impl Scene {
    pub(crate) fn evaluate_progress(
        &self,
        owner: &str,
        index: usize,
        progress: f64,
    ) -> Result<Self, &'static str> {
        let key = self.animation.key(owner, index)?;
        let step = self.animation.transitions.get(key);
        let fraction = step.map_or_else(
            || Transition::default().eased(progress),
            |t| t.eased(progress),
        );
        self.evaluate(owner, index, fraction)
    }
}
