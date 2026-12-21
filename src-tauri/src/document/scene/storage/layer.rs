use super::{
    Content, Object, Point,
    kind::Kind,
    outline::Field,
    path::{Knot, Tool},
    style::{Bullet, Style},
};
use crate::document::scene::{
    arc::CircularArc,
    flex::{Flex, Sizing},
};
use serde::{Deserialize, Serialize};

#[derive(Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub(super) struct Layer {
    #[serde(rename = "pdfIndex")]
    pub pdf_index: Option<usize>,
    #[serde(rename = "pdfPage")]
    pub pdf_page: Option<usize>,
    pub mirror: Option<[bool; 2]>,
    pub transpose: Option<bool>,
    pub tile: Option<super::super::tile::ImageTile>,
    pub shear: Option<super::super::ImageShear>,
    pub crop: Option<super::super::ImageCrop>,
    #[serde(rename = "pathCrop")]
    pub path_crop: Option<bool>,
    pub artwork: Option<super::super::MathArtwork>,
    pub gradient: Option<super::super::style::Gradient>,
    pub background: Option<String>,
    pub layout: Option<Flex>,
    pub sizing: Option<Sizing>,
    pub rotation: Option<f64>,
    pub opacity: Option<f64>,
    pub x: Option<f64>,
    pub y: Option<f64>,
    #[serde(rename = "autoSize")]
    pub auto_size: Option<bool>,
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub style: Option<Style>,
    #[serde(default, rename = "explicitStyle", skip_serializing_if = "std::ops::Not::not")]
    pub explicit_style: bool,
    pub arc: Option<CircularArc>,
    pub nodes: Option<Vec<Knot>>,
    pub closed: Option<bool>,
}

impl Field {
    pub fn object(
        &self,
        layer: Option<&Layer>,
        parent: Option<String>,
        y: f64,
    ) -> Result<Object, String> {
        let (width, height) = match self.kind {
            Kind::Text => (
                1728.,
                if self.bullet.is_some() {
                    (self.text.lines().count() as f64 * 60.).max(96.)
                } else {
                    96.
                },
            ),
            Kind::Frame => (720., 480.),
            Kind::Circle => (200., 200.),
            Kind::Path(Tool::Line) => (320., 1.),
            _ => (320., 180.),
        };
        let defaults = Layer::default();
        let l = layer.unwrap_or(&defaults);
        let width = l
            .width
            .or_else(|| l.sizing.as_ref().map(|s| s.basis_width))
            .unwrap_or(width);
        let height = l
            .height
            .or_else(|| l.sizing.as_ref().map(|s| s.basis_height))
            .unwrap_or(height);
        let sizing = self.frame.as_ref().map(|_| {
            l.sizing
                .clone()
                .unwrap_or_else(|| Sizing::new(width, height))
        });
        let content = match self.kind {
            Kind::Text => Content::Text {
                auto_size: l.auto_size.unwrap_or(false),
                text: self.text.clone(),
            },
            Kind::Image => Content::Image {
                src: self.text.clone(),
                tile: l.tile,
                crop: l.crop,
                path_crop: l.path_crop.unwrap_or_default(),
                shear: l.shear,
                mirror: l.mirror,
                transpose: l.transpose.unwrap_or_default(),
            },
            Kind::Svg => Content::Svg {
                source: self.text.clone(),
            },
            Kind::Html => Content::Html {
                source: self.text.clone(),
            },
            Kind::Math => Content::Math {
                artwork: l.artwork.clone().filter(super::super::MathArtwork::valid),
                source: self.text.clone(),
            },
            Kind::Rectangle => Content::Rectangle,
            Kind::Frame => Content::Frame {
                layout: l.layout.clone().unwrap_or_default(),
            },
            Kind::Circle => Content::Circle { arc: l.arc },
            Kind::Path(tool) => {
                let closed = l.closed.unwrap_or(false);
                let nodes = l.nodes.clone().unwrap_or_else(|| {
                    if tool == Tool::Line {
                        vec![Knot::new(0., 0.5), Knot::new(1., 0.5)]
                    } else {
                        vec![Knot::new(0., 1.), Knot::new(0.5, 0.), Knot::new(1., 1.)]
                    }
                });
                tool.validate(&nodes, closed)?;
                Content::Path {
                    tool,
                    nodes,
                    closed,
                }
            }
        };
        let mut object = Object {
            pdf: self.pdf.clone(),
            pdf_index: self.pdf.as_ref().and(l.pdf_index),
            pdf_page: self.pdf.as_ref().map(|_| l.pdf_page.unwrap_or(1)),
            playback: crate::document::scene::animation::Playback {
                rotation: l.rotation.unwrap_or_default(),
                opacity: l.opacity.unwrap_or(1.),
                ..Default::default()
            },
            groups: self.groups.clone(),
            frame: self.frame.clone(),
            sizing,
            local: Point {
                x: l.x.unwrap_or(96.),
                y: l.y.unwrap_or(y),
            },
            width,
            height,
            style: None,
            content,
            parent,
        };
        if object.pdf_page == Some(0) {
            return Err("layout.lisp: PDF page numbers start at 1".into());
        }
        if !object.local.valid()
            || !object.playback.rotation.is_finite()
            || !(0.0..=1.0).contains(&object.playback.opacity)
            || width <= 0.
            || height <= 0.
            || (self.kind == Kind::Circle && self.frame.is_none() && width != height)
        {
            return Err(format!("layout.lisp: invalid bounds for {}", self.id));
        }
        let default = Style::from(&object.content);
        let mut style = l.style.clone().unwrap_or_else(|| default.clone());
        // Org owns list membership. The layout keeps the chosen glyph.
        if let Some(t) = &mut style.typography {
            super::style::markup::overlay(&mut t.runs, &self.emphasis);
            t.bullet = match (self.bullet, t.bullet) {
                (Some(Bullet::Disc), Some(Bullet::None | Bullet::Number) | None) => {
                    Some(Bullet::Disc)
                }
                (Some(Bullet::Disc), custom) => custom,
                (None, Some(Bullet::None)) => Some(Bullet::None),
                (other, _) => other,
            };
        }
        if l.explicit_style || style != default {
            object.set_style(style)?;
        }
        Ok(object)
    }
}
