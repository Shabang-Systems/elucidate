use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Viewport {
    pub(super) x: f64,
    pub(super) y: f64,
    pub(super) zoom: f64,
}

impl Viewport {
    pub fn new(width: f64) -> Self {
        Self {
            x: 0.0,
            y: 0.0,
            zoom: (width * 0.8 / super::slide::Slide::WIDTH).clamp(0.025, 8.),
        }
    }

    pub fn valid(self) -> bool {
        self.x.is_finite() && self.y.is_finite() && (0.025..=8.0).contains(&self.zoom)
    }
}
