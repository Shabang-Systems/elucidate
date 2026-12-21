use super::{Content, path::Tool};

#[derive(Clone, Copy, PartialEq)]
pub(super) enum Kind {
    Text,
    Image,
    Html,
    Svg,
    Math,
    Frame,
    Rectangle,
    Circle,
    Path(Tool),
}

impl Kind {
    pub fn label(self) -> &'static str {
        match self {
            Self::Image => "Image",
            Self::Html => "HTML",
            Self::Svg => "SVG",
            Self::Math => "Math",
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
            Content::Image { .. } => Self::Image,
            Content::Html { .. } => Self::Html,
            Content::Svg { .. } => Self::Svg,
            Content::Math { .. } => Self::Math,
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
            Self::Image,
            Self::Html,
            Self::Svg,
            Self::Math,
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
