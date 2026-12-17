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
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub(super) straight: bool,
    #[serde(default, rename = "move", skip_serializing_if = "std::ops::Not::not")]
    pub(super) move_to: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) handle: Option<Point>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) incoming: Option<Point>,
}

impl Tool {
    pub(super) fn validate(self, nodes: &[Knot], closed: bool) -> Result<Change, &'static str> {
        if nodes.len() < 2
            || nodes.iter().any(|node| {
                !node.anchor.valid()
                    || !(0.0..=1.).contains(&node.anchor.x)
                    || !(0.0..=1.).contains(&node.anchor.y)
                    || node.handle.is_some_and(|h| !h.valid())
                    || node.incoming.is_some_and(|h| !h.valid())
            })
        {
            return Err("invalid_path");
        }
        match self {
            Self::Line
                if !closed
                    && nodes.len() == 2
                    && nodes
                        .iter()
                        .all(|n| n.handle.is_none() && n.incoming.is_none()) =>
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
            incoming: None,
            straight: false,
            move_to: false,
        }
    }
}

#[derive(Deserialize)]
pub(crate) struct Replacement {
    id: String,
    origin: Point,
    width: f64,
    height: f64,
    content: super::Content,
}

impl super::Scene {
    // Editing and joining share one validation and world-to-slide conversion.
    pub(super) fn replace_path(
        &mut self,
        path: Replacement,
        remove: Option<Vec<String>>,
    ) -> Result<Change, &'static str> {
        use super::Content;
        let Replacement {
            id,
            origin,
            width,
            height,
            content,
        } = path;
        if !origin.valid()
            || !width.is_finite()
            || !height.is_finite()
            || width <= 0.
            || height <= 0.
        {
            return Err("invalid_path");
        }
        let object = self.objects.get(&id).ok_or("unknown_object")?;
        let (
            Content::Path { tool: prior, .. },
            Content::Path {
                tool,
                nodes,
                closed,
            },
        ) = (&object.content, &content)
        else {
            return Err("not_path");
        };
        tool.validate(nodes, *closed)?;
        let base = object
            .parent
            .as_ref()
            .map(|key| self.slides[key].origin)
            .unwrap_or_default();
        let local = Point {
            x: origin.x - base.x,
            y: origin.y - base.y,
        };
        if !local.valid() {
            return Err("invalid_position");
        }
        let change = if let Some(remove) = remove {
            if remove.is_empty() || *tool != Tool::Pen || *closed {
                return Err("invalid_join");
            }
            let mut sources = std::collections::HashSet::new();
            let mut count = 0;
            for key in std::iter::once(&id).chain(&remove) {
                let object = self.objects.get(key).ok_or("unknown_object")?;
                let Content::Path {
                    nodes,
                    closed: false,
                    ..
                } = &object.content
                else {
                    return Err("invalid_join");
                };
                if !sources.insert(key) {
                    return Err("invalid_join");
                }
                count += nodes.len();
            }
            if !(count - remove.len()..=count).contains(&nodes.len()) {
                return Err("invalid_join");
            }
            self.delete(remove)?;
            Change::JoinPaths
        } else {
            if tool != prior && *tool != Tool::Pen {
                return Err("path_tool_changed");
            }
            Change::EditPath
        };
        let object = std::sync::Arc::make_mut(self.objects.get_mut(&id).ok_or("unknown_object")?);
        object.local = local;
        object.width = width;
        object.height = height;
        if *closed && let Some(style) = &mut object.style {
            style.start_cap = None;
            style.end_cap = None;
            style.start_cap_size = None;
            style.end_cap_size = None;
        }
        object.content = content;
        Ok(change)
    }
}
