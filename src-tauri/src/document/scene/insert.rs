use super::{Change, Content, Object, Point, Scene, storage::valid_asset, style::Style};
use serde::Deserialize;
use std::sync::Arc;

#[derive(Deserialize)]
pub(crate) struct Page {
    pub id: String,
    pub pointer: Point,
    pub items: Vec<Item>,
}

#[derive(Deserialize)]
pub(crate) struct Sheet {
    pub id: String,
    #[serde(flatten)]
    pub origin: Point,
    pub width: f64,
    pub height: f64,
    pub name: Option<String>,
    pub notes: Option<String>,
    pub background: Option<String>,
    pub gradient: Option<super::style::Gradient>,
    pub pdf: Option<String>,
    pub items: Vec<Item>,
}

#[derive(Deserialize, Default)]
pub(crate) struct Item {
    pub id: String,
    #[serde(flatten)]
    pub origin: Point,
    pub width: f64,
    pub height: f64,
    pub content: Content,
    pub style: Option<Style>,
    #[serde(default)]
    pub groups: Vec<String>,
    pub rotation: Option<f64>,
    pub opacity: Option<f64>,
}

impl Scene {
    // Import a page without running layout or rebuilding the outline between its members.
    pub(super) fn insert_item(
        &mut self,
        item: Item,
        pointer: Point,
        absolute: bool,
        pdf: Option<(String, usize, usize)>,
    ) -> Result<Change, &'static str> {
        let Item {
            id,
            origin,
            width,
            height,
            content,
            style,
            groups,
            rotation,
            opacity,
        } = item;
        if !origin.valid()
            || !pointer.valid()
            || !width.is_finite()
            || !height.is_finite()
            || width <= 0.
            || height <= 0.
            || groups.iter().any(|g| uuid::Uuid::try_parse(g).is_err())
            || self.slides.contains_key(&id)
            || self.objects.contains_key(&id)
            || opacity.is_some_and(|a| !(0.0..=1.).contains(&a))
            || rotation.is_some_and(|r| !r.is_finite())
        {
            return Err("invalid_scene_edit");
        }
        let change = match &content {
            Content::Path {
                tool,
                nodes,
                closed,
            } => tool.validate(nodes, *closed)?,
            Content::Circle { .. } if width == height => Change::AddCircle,
            Content::Text { .. } => Change::AddText,
            Content::Image { src, .. } if valid_asset(src, false) => Change::AddObject,
            Content::Math {
                artwork: Some(image),
                ..
            } if !image.valid() => return Err("invalid_asset"),
            Content::Html { .. }
            | Content::Svg { .. }
            | Content::Math { .. }
            | Content::Rectangle => Change::AddObject,
            Content::Frame { .. } => Change::AddFrame,
            _ => return Err("invalid_scene_edit"),
        };
        let (pdf, pdf_page, pdf_index) = match pdf {
            Some((src, page, index)) => (Some(src), Some(page), Some(index)),
            None => (None, None, None),
        };
        let mut object = Object {
            playback: super::animation::Playback {
                rotation: rotation.unwrap_or_default(),
                opacity: opacity.unwrap_or(1.),
                ..Default::default()
            },
            pdf,
            pdf_index,
            pdf_page,
            groups,
            style: None,
            frame: None,
            sizing: None,
            content,
            parent: None,
            local: origin,
            width,
            height,
        };
        if let Some(style) = style {
            object.set_style(style)?;
        }
        self.object_order.push(id.clone());
        self.objects.insert(id.clone(), Arc::new(object));
        self.place(&id, origin, pointer, absolute)?;
        Ok(change)
    }
}
