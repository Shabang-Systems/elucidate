use super::{Change, Point};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Tool {
    Line,
    Sketch,
    Pen,
}

// Anchors are fractions of the object bounds. The tangent is a relative vector,
// so moving and resizing reuse the same path geometry.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub(crate) struct Knot {
    #[serde(flatten)]
    pub(super) anchor: Point,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) handle: Option<Point>,
}

impl Tool {
    pub(super) fn validate(self, nodes: &[Knot], closed: bool) -> Result<Change, &'static str> {
        if nodes.len() < 2
            || nodes.iter().any(|node| {
                !node.anchor.valid()
                    || !(0.0..=1.).contains(&node.anchor.x)
                    || !(0.0..=1.).contains(&node.anchor.y)
                    || node.handle.is_some_and(|h| !h.valid())
            })
        {
            return Err("invalid_path");
        }
        match self {
            Self::Line
                if !closed && nodes.len() == 2 && nodes.iter().all(|n| n.handle.is_none()) =>
            {
                Ok(Change::AddLine)
            }
            Self::Sketch if !closed => Ok(Change::AddSketch),
            Self::Pen if !closed || nodes.len() >= 3 => Ok(Change::AddPath),
            _ => Err("invalid_path"),
        }
    }
}

impl Knot {
    pub(super) fn new(x: f64, y: f64) -> Self {
        Self {
            anchor: Point { x, y },
            handle: None,
        }
    }
}
