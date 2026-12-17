use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Serialize)]
pub(crate) struct Point {
    pub x: f64,
    pub y: f64,
}

impl Point {
    pub fn valid(self) -> bool {
        self.x.is_finite() && self.y.is_finite()
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub(super) struct Slide {
    #[serde(flatten)]
    pub origin: Point,
    pub width: f64,
    pub height: f64,
    #[serde(default = "opaque")]
    pub opacity: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gradient: Option<super::scene::style::Gradient>,
    pub background: Option<String>,
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
    pub children: Vec<String>,
}

fn opaque() -> f64 {
    1.
}

impl Slide {
    pub const WIDTH: f64 = 1920.;

    pub fn new(origin: Point) -> Self {
        Self {
            origin,
            width: Self::WIDTH,
            name: None,
            notes: None,
            opacity: opaque(),
            gradient: None,
            background: None,
            height: 1080.0,
            children: Vec::new(),
        }
    }

    pub fn valid_size(width: f64, height: f64) -> bool {
        [width, height]
            .into_iter()
            .all(|n| (1.0..=100000.0).contains(&n))
    }

    pub fn contains(&self, point: Point) -> bool {
        (self.origin.x..self.origin.x + self.width).contains(&point.x)
            && (self.origin.y..self.origin.y + self.height).contains(&point.y)
    }
}
