use super::{Content, path::Tool};

#[derive(Clone, Copy, PartialEq)]
pub(super) enum Kind {
    Text,
    Frame,
    Rectangle,
    Circle,
    Path(Tool),
}

impl Kind {
    pub fn label(self) -> &'static str {
        match self {
            Self::Text => "Text",
            Self::Frame => "Frame",
            Self::Rectangle => "Rectangle",
            Self::Circle => "Circle",
            Self::Path(Tool::Line) => "Line",
            Self::Path(Tool::Sketch) => "Sketch",
            Self::Path(Tool::Pen) => "Path",
        }
    }
}

impl From<&Content> for Kind {
    fn from(content: &Content) -> Self {
        match content {
            Content::Text { .. } => Self::Text,
            Content::Frame { .. } => Self::Frame,
            Content::Circle { .. } => Self::Circle,
            Content::Rectangle => Self::Rectangle,
            Content::Path { tool, .. } => Self::Path(*tool),
        }
    }
}

impl std::str::FromStr for Kind {
    type Err = ();
    fn from_str(value: &str) -> Result<Self, ()> {
        [
            Self::Text,
            Self::Frame,
            Self::Rectangle,
            Self::Circle,
            Self::Path(Tool::Line),
            Self::Path(Tool::Sketch),
            Self::Path(Tool::Pen),
        ]
        .into_iter()
        .find(|kind| kind.label() == value)
        .ok_or(())
    }
}
