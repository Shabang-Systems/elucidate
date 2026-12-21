pub(crate) mod alignment;
pub(crate) mod animation;
mod arc;
mod arrange;
mod delete;
mod duplicate;
mod flex;
mod group;
mod group_resize;
mod insert;
mod membership;
mod paste;
mod path;
mod pivot;
mod reflow;
mod resize;
mod stack;
pub(crate) mod storage;
pub(super) mod style;
mod templates;
mod tile;
mod transform;
use super::Change;
use super::slide::{Point, Slide};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, sync::Arc};

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Scene {
    #[serde(default)]
    library: Arc<templates::Library>,
    #[serde(default)]
    animation: animation::Animation,
    slides: HashMap<String, Arc<Slide>>,
    order: Vec<String>,
    objects: HashMap<String, Arc<Object>>,
    object_order: Vec<String>,
    #[serde(skip)]
    canvas_index: Option<usize>,
    #[serde(skip)]
    canvas_id: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct MathArtwork {
    src: String,
    stamp: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    ink: Option<ImageCrop>,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

impl MathArtwork {
    fn valid(&self) -> bool {
        storage::valid_asset(&self.src, false)
            && self.ink.is_none_or(|crop| crop.0.iter().all(|edge| *edge >= 0.))
            && self.width > 0.
            && self.height > 0.
            && [self.x, self.y, self.width, self.height]
                .iter()
                .all(|n| n.abs() <= 16.)
    }
}

// Signed displacement between the top and bottom edges, in box widths.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(try_from = "f64")]
pub(crate) struct ImageShear(f64);

impl TryFrom<f64> for ImageShear {
    type Error = &'static str;

    fn try_from(value: f64) -> Result<Self, Self::Error> {
        (value.abs() < 1.).then_some(Self(value)).ok_or("invalid_image_shear")
    }
}

// Insets are fractions of the original image size. Negative insets
// add empty space. An empty source rectangle has no valid projection.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(try_from = "[f64; 4]")]
pub(crate) struct ImageCrop([f64; 4]);

impl TryFrom<[f64; 4]> for ImageCrop {
    type Error = &'static str;

    fn try_from(edges: [f64; 4]) -> Result<Self, Self::Error> {
        let [left, top, right, bottom] = edges;
        if !edges.iter().all(|v| v.is_finite())
            || left + right >= 1.
            || top + bottom >= 1.
        {
            return Err("invalid_image_crop");
        }
        Ok(Self(edges))
    }
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub(crate) enum Content {
    #[default]
    Rectangle,
    Image {
        src: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        crop: Option<ImageCrop>,
        #[serde(rename = "pathCrop", default, skip_serializing_if = "std::ops::Not::not")]
        path_crop: bool,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        shear: Option<ImageShear>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        tile: Option<tile::ImageTile>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        mirror: Option<[bool; 2]>,
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        transpose: bool,
    },
    Svg {
        source: String,
    },
    Html {
        source: String,
    },
    Math {
        source: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        artwork: Option<MathArtwork>,
    },
    Frame {
        #[serde(default)]
        layout: flex::Flex,
    },
    Circle {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        arc: Option<arc::CircularArc>,
    },
    Path {
        tool: path::Tool,
        closed: bool,
        nodes: Vec<path::Knot>,
    },
    Text {
        #[serde(default, rename = "autoSize")]
        auto_size: bool,
        text: String,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
struct Object {
    #[serde(skip_serializing_if = "Option::is_none")]
    pdf: Option<String>,
    #[serde(rename = "pdfIndex", skip_serializing_if = "Option::is_none")]
    pdf_index: Option<usize>,
    #[serde(rename = "pdfPage", skip_serializing_if = "Option::is_none")]
    pdf_page: Option<usize>,
    #[serde(flatten)]
    playback: animation::Playback,
    #[serde(default)]
    #[serde(skip_serializing_if = "Vec::is_empty")]
    groups: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    frame: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    sizing: Option<flex::Sizing>,
    #[serde(skip_serializing_if = "Option::is_none")]
    style: Option<style::Style>,
    content: Content,
    parent: Option<String>,
    #[serde(flatten)]
    local: Point,
    width: f64,
    height: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Placement {
    X,
    Y,
    Width,
    Height,
    Rotation,
    Opacity,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub(crate) enum Edit {
    SaveTemplate {
        #[serde(rename = "pdfFont")]
        pdf_font: Option<String>,
        id: String,
        name: String,
    },
    ApplyTemplate {
        #[serde(rename = "pdfFont")]
        pdf_font: Option<String>,
        id: String,
        name: String,
        size: Option<[f64; 2]>,
    },
    SetDefaultTemplate {
        #[serde(rename = "pdfFont")]
        pdf_font: Option<String>,
        kind: String,
        name: Option<String>,
    },
    RemoveTemplate {
        kind: String,
        name: String,
    },
    Swatches {
        colors: Vec<String>,
    },
    SetSvg {
        id: String,
        source: String,
    },
    SetHtml {
        id: String,
        source: String,
    },
    SetMath {
        id: String,
        size: Option<[f64; 2]>,
        source: String,
    },
    Paste {
        fragment: Box<Scene>,
    },
    ImportSlides {
        pages: Vec<insert::Sheet>,
        animation: animation::Animation,
    },
    ImportPdf {
        src: String,
        pages: Vec<insert::Page>,
    },
    Animate {
        animation: animation::Animation,
    },
    Pose {
        owner: String,
        index: usize,
        edit: Box<Edit>,
    },
    Group {
        id: String,
        ids: Vec<String>,
        scope: Option<String>,
    },
    Ungroup {
        id: String,
    },
    SetGradient {
        id: String,
        gradient: style::Gradient,
    },
    SetBackground {
        id: String,
        color: String,
    },
    EqualizeChildren {
        id: String,
    },
    SetLayout {
        id: String,
        layout: Option<flex::Flex>,
        sizing: Option<flex::Sizing>,
    },
    Duplicate {
        copies: HashMap<String, String>,
        #[serde(default, rename = "groupCopies")]
        group_copies: HashMap<String, String>,
        delta: Point,
        #[serde(default)]
        absolute: bool,
        pointer: Point,
    },
    Transform {
        ids: Vec<String>,
        action: transform::Transform,
    },
    Stack {
        ids: Vec<String>,
        action: stack::Stack,
    },
    JoinPaths {
        remove: Vec<String>,
        #[serde(flatten)]
        path: path::Replacement,
    },
    Arrange {
        ids: Vec<String>,
        action: arrange::Arrangement,
    },
    MoveObjects {
        ids: Vec<String>,
        delta: Point,
    },
    DeleteItems {
        ids: Vec<String>,
    },
    AddSlide {
        id: String,
        origin: Point,
    },
    SetNotes {
        id: String,
        notes: String,
    },
    RenameSlide {
        id: String,
        name: String,
    },
    MoveSlide {
        id: String,
        origin: Point,
    },
    SetPath(path::Replacement),
    SetTiles {
        tiles: HashMap<String, tile::ImageTile>,
    },
    SetImageShear {
        ids: Vec<String>,
        value: ImageShear,
    },
    SetCrops {
        crops: HashMap<String, ImageCrop>,
    },
    SetArcs {
        arcs: HashMap<String, arc::CircularArc>,
    },
    TransformSelection {
        ids: Vec<String>,
        field: Placement,
        value: f64,
    },
    SetPlacement {
        id: String,
        field: Placement,
        value: f64,
    },
    ReplaceFonts {
        replacements: HashMap<String, String>,
    },
    SetStyle {
        styles: HashMap<String, style::Style>,
        #[serde(default)]
        sizes: HashMap<String, [f64; 2]>,
    },
    SetText {
        id: String,
        #[serde(rename = "autoSize")]
        auto_size: Option<bool>,
        runs: Option<Vec<style::TextRun>>,
        text: String,
        size: Option<[f64; 2]>,
    },
    AddObject {
        id: String,
        #[serde(default)]
        content: Content,
        #[serde(default)]
        absolute: bool,
        pointer: Option<Point>,
        origin: Point,
        width: f64,
        height: f64,
    },
    ResizeGroup {
        #[serde(default)]
        proportional: bool,
        #[serde(default)]
        scale: bool,
        #[serde(default)]
        single: bool,
        id: String,
        handle: resize::Handle,
        delta: Point,
    },
    ResizeObject {
        id: String,
        handle: resize::Handle,
        #[serde(default)]
        fit: [bool; 2],
        delta: Point,
    },
    MoveObject {
        id: String,
        origin: Point,
        #[serde(default)]
        absolute: bool,
        pointer: Point,
    },
}

impl Object {
    fn apply_measured_style(
        &mut self,
        style: style::Style,
        size: Option<[f64; 2]>,
    ) -> Result<(), &'static str> {
        self.set_style(style)?;
        if matches!(
            self.content,
            Content::Text {
                auto_size: true,
                ..
            }
        ) {
            self.set_intrinsic_size(size)?;
        }
        Ok(())
    }

    fn set_intrinsic_size(&mut self, size: Option<[f64; 2]>) -> Result<(), &'static str> {
        if self.frame.is_none()
            && let Some([width, height]) = size
        {
            if !width.is_finite() || !height.is_finite() || width <= 0. || height <= 0. {
                return Err("invalid_text_size");
            }
            self.width = width;
            self.height = height;
        }
        Ok(())
    }
}

impl Scene {
    fn set_source(
        &mut self,
        id: &str,
        content: Content,
        size: Option<[f64; 2]>,
    ) -> Result<Change, &'static str> {
        let object = self.objects.get_mut(id).ok_or("unknown_object")?;
        if std::mem::discriminant(&object.content) != std::mem::discriminant(&content) {
            return Err("wrong_source_type");
        }
        let object = Arc::make_mut(object);
        object.set_intrinsic_size(size)?;
        object.content = content;
        Ok(Change::EditText)
    }

    pub(super) fn apply(&mut self, edit: Edit) -> Result<Change, &'static str> {
        let change = match edit {
            Edit::SaveTemplate { id, name, pdf_font } => {
                return self.save_template(id, name, pdf_font);
            }
            Edit::ApplyTemplate {
                id,
                name,
                size,
                pdf_font,
            } => self.apply_template(id, name, size, pdf_font, None),
            Edit::SetDefaultTemplate {
                kind,
                name,
                pdf_font,
            } => {
                let library = Arc::make_mut(&mut self.library);
                if let Some(name) = name {
                    if pdf_font.is_some() {
                        library
                            .templates
                            .iter_mut()
                            .find(|t| t.kind == kind && t.name == name)
                            .ok_or("unknown_template")?
                            .bind_pdf_font(pdf_font)?;
                    }
                    library.defaults.insert(kind, name);
                } else {
                    library.defaults.remove(&kind);
                }
                library.validate()?;
                return Ok(Change::SaveTemplate);
            }
            Edit::RemoveTemplate { kind, name } => {
                let library = Arc::make_mut(&mut self.library);
                if library.defaults.get(&kind) == Some(&name) {
                    library.defaults.remove(&kind);
                }
                library
                    .templates
                    .retain(|t| t.name != name || t.kind != kind);
                return Ok(Change::SaveTemplate);
            }
            Edit::Swatches { colors } => {
                let library = Arc::make_mut(&mut self.library);
                library.swatches = colors;
                library.validate()?;
                return Ok(Change::Swatches);
            }
            Edit::Animate { animation } => {
                self.animation = animation;
                self.prune_animation();
                self.validate_animation()?;
                return Ok(Change::Animate);
            }
            Edit::Pose { owner, index, edit } => return self.pose(&owner, index, *edit),
            Edit::Group { id, ids, scope } => return self.group(id, ids, scope),
            Edit::Ungroup { id } => self.ungroup(&id),
            Edit::SetGradient { id, gradient } => {
                let slide = self.slides.get_mut(&id).ok_or("unknown_slide")?;
                Arc::make_mut(slide).gradient = Some(gradient);
                Ok(Change::SetBackground)
            }
            Edit::SetBackground { id, color } if style::valid_color(&color) => {
                let slide = self.slides.get_mut(&id).ok_or("unknown_slide")?;
                Arc::make_mut(slide).background = Some(color);
                Ok(Change::SetBackground)
            }
            Edit::EqualizeChildren { id } => self.equalize_children(&id),
            Edit::SetLayout { id, layout, sizing } => {
                let object = Arc::make_mut(self.objects.get_mut(&id).ok_or("unknown_object")?);
                if let Some(layout) = layout {
                    if !matches!(object.content, Content::Frame { .. }) {
                        return Err("not_frame");
                    }
                    object.content = Content::Frame { layout };
                }
                if let Some(sizing) = sizing {
                    if object.frame.is_none() {
                        return Err("not_frame_child");
                    }
                    object.sizing = Some(sizing);
                }
                Ok(Change::SetLayout)
            }
            Edit::Duplicate {
                copies,
                group_copies,
                delta,
                absolute,
                pointer,
            } => self.duplicate(copies, group_copies, delta, pointer, absolute),
            Edit::Transform { ids, action } => self.transform(ids, action),
            Edit::Stack { ids, action } => self.stack(ids, action),
            Edit::Arrange { ids, action } => self.arrange(&ids, action),
            Edit::DeleteItems { ids } => self.delete(ids),
            Edit::MoveObjects { ids, delta } if delta.valid() && !ids.is_empty() => {
                let ids: Vec<_> = ids
                    .iter()
                    .filter(|id| !self.has_ancestor(id, |p| ids.iter().any(|key| key == p)))
                    .cloned()
                    .collect();
                for id in ids {
                    let object = self.objects.get(&id).ok_or("unknown_object")?;
                    let origin = self.world_origin(object, delta);
                    self.place_centered(&id, origin)?;
                }
                Ok(Change::MoveObjects)
            }
            Edit::AddSlide { id, origin }
                if origin.valid()
                    && !self.slides.contains_key(&id)
                    && !self.objects.contains_key(&id) =>
            {
                self.order.push(id.clone());
                self.slides.insert(id.clone(), Arc::new(Slide::new(origin)));
                self.apply_default(id)?;
                Ok(Change::AddSlide)
            }
            Edit::ReplaceFonts { replacements } => {
                if replacements.is_empty()
                    || replacements.values().any(|name| {
                        name.trim().is_empty()
                            || name.len() > 1024
                            || name.chars().any(char::is_control)
                            || name.trim().to_ascii_lowercase().starts_with("switzer")
                    })
                {
                    return Err("invalid_font");
                }
                let labels = self.objects.values_mut()
                    .filter(|object| object.style.as_ref().is_some_and(|s| s.typography.is_some()))
                    .map(Arc::make_mut);
                style::replace_fonts(labels, Some(&mut self.animation), &replacements);
                for template in &mut Arc::make_mut(&mut self.library).templates {
                    let objects = template.objects.iter_mut().map(|(_, object)| object);
                    style::replace_fonts(objects, template.animation.as_mut(), &replacements);
                }
                self.validate_animation()?;
                self.library.validate()?;
                return Ok(Change::SetStyle);
            }
            Edit::SetNotes { id, notes } => {
                let slide = self.slides.get_mut(&id).ok_or("unknown_slide")?;
                Arc::make_mut(slide).notes = (!notes.is_empty()).then_some(notes);
                return Ok(Change::SetNotes);
            }
            Edit::RenameSlide { id, name } => {
                let slide = self.slides.get_mut(&id).ok_or("unknown_slide")?;
                let name = name.trim();
                Arc::make_mut(slide).name = (!name.is_empty()).then(|| name.to_owned());
                Ok(Change::RenameSlide)
            }
            Edit::MoveSlide { id, origin } if origin.valid() => {
                let slide = self.slides.get_mut(&id).ok_or("unknown_slide")?;
                Arc::make_mut(slide).origin = origin;
                Ok(Change::MoveSlide)
            }
            Edit::JoinPaths { remove, path } => self.replace_path(path, Some(remove)),
            Edit::SetPath(path) => self.replace_path(path, None),
            Edit::SetTiles { tiles } if !tiles.is_empty() => {
                for (id, value) in tiles {
                    let object = self.objects.get_mut(&id).ok_or("unknown_object")?;
                    let Content::Image { tile, .. } = &mut Arc::make_mut(object).content else {
                        return Err("not_image");
                    };
                    *tile = Some(value);
                }
                Ok(Change::EditTile)
            }
            Edit::SetImageShear { ids, value } if !ids.is_empty() => {
                for id in ids {
                    let object = self.objects.get_mut(&id).ok_or("unknown_object")?;
                    let Content::Image { shear, .. } = &mut Arc::make_mut(object).content else {
                        return Err("not_image");
                    };
                    *shear = Some(value);
                }
                Ok(Change::EditImageShear)
            }
            Edit::SetCrops { crops } if !crops.is_empty() => {
                for (id, value) in crops {
                    let object = self.objects.get_mut(&id).ok_or("unknown_object")?;
                    let Content::Image { crop, .. } = &mut Arc::make_mut(object).content else {
                        return Err("not_image");
                    };
                    *crop = Some(value);
                }
                Ok(Change::EditCrop)
            }
            Edit::SetArcs { arcs } => self.set_arcs(arcs),
            Edit::TransformSelection { ids, field, value } if value.is_finite() => {
                self.transform_selection(ids, field, value)
            }
            Edit::SetPlacement {
                id,
                field: Placement::Opacity,
                value,
            } if self.slides.contains_key(&id) && (0.0..=1.0).contains(&value) => {
                Arc::make_mut(self.slides.get_mut(&id).unwrap()).opacity = value;
                Ok(Change::SetPlacement)
            }
            Edit::SetPlacement { id, field, value } if value.is_finite() => {
                let object = Arc::make_mut(self.objects.get_mut(&id).ok_or("unknown_object")?);
                match field {
                    Placement::Opacity if (0.0..=1.0).contains(&value) => {
                        object.playback.opacity = value
                    }
                    Placement::Rotation => object.playback.rotation = value,
                    Placement::X if object.frame.is_none() => object.local.x = value,
                    Placement::Y if object.frame.is_none() => object.local.y = value,
                    Placement::Width | Placement::Height
                        if object.frame.is_none() && value >= 1. =>
                    {
                        if matches!(field, Placement::Width)
                            || matches!(object.content, Content::Circle { .. })
                        {
                            object.width = value;
                        }
                        if matches!(field, Placement::Height)
                            || matches!(object.content, Content::Circle { .. })
                        {
                            object.height = value;
                        }
                        if let Content::Text { auto_size, .. } = &mut object.content {
                            *auto_size = false;
                        }
                    }
                    _ => return Err("invalid_placement"),
                }
                Ok(Change::SetPlacement)
            }
            Edit::SetStyle { styles, sizes } if !styles.is_empty() => {
                for (id, style) in styles {
                    let object = self.objects.get_mut(&id).ok_or("unknown_object")?;
                    Arc::make_mut(object).apply_measured_style(style, sizes.get(&id).copied())?;
                }
                Ok(Change::SetStyle)
            }
            Edit::SetText {
                id,
                auto_size: sizing,
                text,
                size,
                runs,
            } => {
                let object = self.objects.get_mut(&id).ok_or("unknown_object")?;
                let object = Arc::make_mut(object);
                let Content::Text {
                    text: value,
                    auto_size,
                } = &mut object.content
                else {
                    return Err("not_text");
                };
                let length = runs
                    .as_ref()
                    .map(|_| text.encode_utf16().count())
                    .unwrap_or_default();
                *value = text;
                if let Some(enabled) = sizing {
                    *auto_size = enabled;
                }
                if *auto_size {
                    object.set_intrinsic_size(size)?;
                }
                if let Some(runs) = runs {
                    if runs.last().is_some_and(|run| run.end > length) {
                        return Err("invalid_text_range");
                    }
                    let mut style = object
                        .style
                        .clone()
                        .unwrap_or_else(|| style::Style::from(&object.content));
                    style.typography.as_mut().ok_or("not_text")?.runs = runs;
                    object.set_style(style)?;
                }
                Ok(Change::EditText)
            }
            Edit::SetSvg { id, source } => self.set_source(&id, Content::Svg { source }, None),
            Edit::SetHtml { id, source } => self.set_source(&id, Content::Html { source }, None),
            Edit::SetMath { id, source, size } => {
                let artwork = match &self.objects.get(&id).ok_or("unknown_object")?.content {
                    Content::Math { artwork, .. } => artwork.clone(),
                    _ => return Err("wrong_source_type"),
                };
                self.set_source(&id, Content::Math { source, artwork }, size)
            }
            Edit::AddObject {
                id,
                content,
                absolute,
                pointer,
                origin,
                width,
                height,
            } => {
                let change = self.insert_item(
                    insert::Item {
                        id: id.clone(),
                        content,
                        origin,
                        width,
                        height,
                        ..Default::default()
                    },
                    pointer.unwrap_or(origin),
                    absolute,
                    None,
                )?;
                self.apply_default(id)?;
                Ok(change)
            }
            Edit::Paste { mut fragment } => {
                fragment.validate_fragment()?;
                if !self.fragment_ids().is_disjoint(&fragment.fragment_ids()) {
                    return Err("duplicate_id");
                }
                for id in &fragment.object_order {
                    if let Some(parent) = &fragment.objects[id].parent
                        && !fragment.slides.contains_key(parent)
                    {
                        let slide = self.slides.get_mut(parent).ok_or("unknown_slide")?;
                        Arc::make_mut(slide).children.push(id.clone());
                    }
                }
                self.order.extend(fragment.order);
                self.slides.extend(fragment.slides);
                self.object_order.extend(fragment.object_order);
                self.objects.extend(fragment.objects);
                self.animation
                    .slide_links
                    .extend(fragment.animation.slide_links.drain());
                self.animation.extend_tracks(fragment.animation);
                Ok(Change::Paste)
            }
            Edit::ImportSlides { pages, animation } if !pages.is_empty() => {
                if self.order.is_empty() {
                    self.animation.start = animation.start;
                    self.animation.ends = animation.ends;
                }
                for (index, page) in pages.into_iter().enumerate() {
                    let origin = page.origin;
                    if !origin.valid()
                        || !Slide::valid_size(page.width, page.height)
                        || page.name.as_ref().is_some_and(|n| n.contains(['\n', '\r']))
                        || page
                            .background
                            .as_deref()
                            .is_some_and(|c| !style::valid_color(c))
                        || page
                            .pdf
                            .as_deref()
                            .is_some_and(|s| !storage::valid_asset(s, true))
                        || self.slides.contains_key(&page.id)
                        || self.objects.contains_key(&page.id)
                        || uuid::Uuid::try_parse(&page.id).is_err()
                    {
                        return Err("invalid_import");
                    }
                    self.order.push(page.id.clone());
                    self.slides.insert(
                        page.id,
                        Arc::new(Slide {
                            width: page.width,
                            height: page.height,
                            name: page.name,
                            notes: page.notes.filter(|s| !s.is_empty()),
                            background: page.background,
                            gradient: page.gradient,
                            ..Slide::new(origin)
                        }),
                    );
                    for (i, mut item) in page.items.into_iter().enumerate() {
                        item.origin.x += origin.x;
                        item.origin.y += origin.y;
                        self.insert_item(
                            item,
                            origin,
                            true,
                            page.pdf.clone().map(|src| (src, index + 1, i)),
                        )?;
                    }
                }
                self.animation.sequences.extend(animation.sequences);
                self.animation.transitions.extend(animation.transitions);
                self.animation.end_delays.extend(animation.end_delays);
                self.animation.slide_links.extend(animation.slide_links);
                self.animation.introduced.extend(animation.introduced);
                self.prune_groups();
                self.validate_animation()?;
                Ok(Change::AddSlide)
            }
            Edit::ImportPdf { src, pages }
                if storage::valid_asset(&src, true) && !pages.is_empty() =>
            {
                for (page_index, page) in pages.into_iter().enumerate() {
                    if page.items.is_empty() {
                        return Err("empty_pdf_page");
                    }
                    let mut ids = Vec::with_capacity(page.items.len());
                    for (index, item) in page.items.into_iter().enumerate() {
                        ids.push(item.id.clone());
                        self.insert_item(
                            item,
                            page.pointer,
                            true,
                            Some((src.clone(), page_index + 1, index)),
                        )?;
                    }
                    if ids.len() > 1 {
                        self.group(page.id, ids, None)?;
                    }
                }
                Ok(Change::AddObject)
            }
            Edit::ResizeGroup {
                id,
                handle,
                delta,
                proportional,
                scale,
                single,
            } => self.resize_group(&id, handle, delta, proportional, scale, single),
            Edit::ResizeObject {
                id,
                handle,
                delta,
                mut fit,
            } => {
                // A size equal to the container is Fill only on an unshared axis.
                if fit != [false; 2]
                    && let Some(frame) = self.objects.get(&id).and_then(|o| o.frame.as_ref())
                    && let Content::Frame { layout } = &self.objects[frame].content
                    && self
                        .objects
                        .iter()
                        .any(|(key, o)| key != &id && o.frame.as_ref() == Some(frame))
                {
                    fit[usize::from(layout.direction == flex::Direction::Column)] = false;
                }
                let object = self.objects.get_mut(&id).ok_or("unknown_object")?;
                Arc::make_mut(object).resize(handle, delta, fit)?;
                Ok(Change::ResizeObject)
            }
            Edit::MoveObject {
                id,
                origin,
                absolute,
                pointer,
            } if origin.valid() && pointer.valid() => {
                self.place(&id, origin, pointer, absolute)?;
                Ok(Change::MoveObject)
            }
            _ => Err("invalid_scene_edit"),
        }?;
        if matches!(
            change,
            Change::MoveSlide | Change::RenameSlide | Change::SetBackground | Change::EditArc | Change::EditCrop | Change::EditTile | Change::EditImageShear
        ) {
            return Ok(change);
        }
        if matches!(
            change,
            Change::DeleteObject
                | Change::DeleteItems
                | Change::DeleteSlide
                | Change::JoinPaths
                | Change::Duplicate
        ) {
            self.prune_groups();
        }
        self.prune_animation();
        self.reflow()?;
        // Content-only edits leave the outline untouched.
        if !matches!(
            change,
            Change::SetPlacement
                | Change::SetStyle
                | Change::EditText
                | Change::SetLayout
                | Change::EqualizeChildren
        ) {
            let canvas = self.canvas_children();
            if canvas.is_empty() {
                self.canvas_id = None;
                self.canvas_index = None;
            } else {
                self.canvas_id
                    .get_or_insert_with(|| uuid::Uuid::new_v4().to_string());
            }
            self.object_order = self
                .sections(&canvas)
                .flat_map(|(_, _, children)| children.iter().cloned())
                .collect();
        }
        Ok(change)
    }

    fn canvas_children(&self) -> Vec<String> {
        self.object_order
            .iter()
            .filter(|id| self.objects[*id].parent.is_none())
            .cloned()
            .collect()
    }

    // The canvas is a reserved Org section. Share the traversal between drawing and saving.
    fn sections<'a>(
        &'a self,
        canvas: &'a [String],
    ) -> impl Iterator<Item = (&'a str, &'a str, &'a [String])> {
        let split = self
            .canvas_index
            .unwrap_or(self.order.len())
            .min(self.order.len());
        let (before, after) = self.order.split_at(split);
        let slide = |id: &'a String| {
            let slide = &self.slides[id];
            (
                id.as_str(),
                slide.name.as_deref().unwrap_or("Slide"),
                slide.children.as_slice(),
            )
        };
        before
            .iter()
            .map(slide)
            .chain(self.canvas_id.as_deref().map(|id| (id, "Canvas", canvas)))
            .chain(after.iter().map(slide))
    }

    fn world_origin(&self, object: &Object, delta: Point) -> Point {
        let base = object
            .parent
            .as_ref()
            .map(|key| self.slides[key].origin)
            .unwrap_or_default();
        Point {
            x: base.x + object.local.x + delta.x,
            y: base.y + object.local.y + delta.y,
        }
    }

    fn place_centered(&mut self, id: &str, origin: Point) -> Result<(), &'static str> {
        let object = self.objects.get(id).ok_or("unknown_object")?;
        let center = Point {
            x: origin.x + object.width / 2.,
            y: origin.y + object.height / 2.,
        };
        self.place(id, origin, center, !object.groups.is_empty())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::document::{Command, Document, History};

    #[test]
    fn drop_uses_topmost_frame_and_restores_both_sides_of_ownership() {
        let mut history = History::new(Document::new(800.));
        let start = Point::default();
        let offset = Point { x: 200., y: 80. };
        let origin = Point { x: 185., y: 60. };
        for edit in [
            Edit::AddSlide {
                id: "a".into(),
                origin: start,
            },
            Edit::AddSlide {
                id: "b".into(),
                origin: offset,
            },
            Edit::AddObject {
                content: Content::Rectangle,
                absolute: false,
                pointer: None,
                id: "box".into(),
                origin: start,
                width: 50.,
                height: 50.,
            },
            Edit::MoveObject {
                id: "box".into(),
                origin,
                absolute: false,
                pointer: offset,
            },
            Edit::MoveSlide {
                id: "b".into(),
                origin: start,
            },
        ] {
            Command::Edit { edit }.apply(&mut history).unwrap();
        }
        let scene = &history.current().scene;
        assert_eq!(scene.objects["box"].local, Point { x: -15., y: -20. });
        assert_eq!(scene.objects["box"].parent.as_deref(), Some("b"));
        assert!(scene.slides["a"].children.is_empty());
        assert_eq!(scene.slides["b"].children, ["box"]);
        history.undo();
        history.undo();
        assert_eq!(history.current().scene.slides["a"].children, ["box"]);
        assert!(history.current().scene.slides["b"].children.is_empty());
        let outside = Point { x: -100., y: -50. };
        Command::Edit {
            edit: Edit::MoveObject {
                id: "box".into(),
                origin: outside,
                absolute: false,
                pointer: outside,
            },
        }
        .apply(&mut history)
        .unwrap();
        let scene = &history.current().scene;
        assert_eq!(scene.objects["box"].parent, None);
        assert_eq!(scene.objects["box"].local, outside);
        assert!(scene.slides["a"].children.is_empty());
        assert!(history.select(4));
        history.redo();
        assert_eq!(history.current().scene.slides["b"].origin, start);
        assert_eq!(history.current().scene.slides["b"].children, ["box"]);
    }
}

#[cfg(test)]
mod content_tests {
    use super::*;
    use crate::document::{Command, Document, History};
    use serde_json::json;

    #[test]
    fn text_history_and_circle_geometry() {
        let mut history = History::new(Document::new(800.));
        let add = json!({"type":"addObject","id":"a","origin":{"x":0,"y":0},
            "width":480,"height":144,"content":{"kind":"text","text":""}});
        for value in [
            add.clone(),
            json!({"type":"setText","id":"a","text":"Hello"}),
        ] {
            let edit = serde_json::from_value(value).unwrap();
            Command::Edit { edit }.apply(&mut history).unwrap();
        }
        assert_eq!(
            history.current().scene.objects["a"].content,
            Content::Text {
                auto_size: false,
                text: "Hello".into()
            }
        );
        history.undo();
        assert_eq!(
            history.current().scene.objects["a"].content,
            Content::Text {
                auto_size: false,
                text: String::new()
            }
        );
        let mut circle = add;
        circle["id"] = json!("b");
        circle["content"] = json!({"kind":"circle"});
        let edit = serde_json::from_value(circle.clone()).unwrap();
        assert!(Command::Edit { edit }.apply(&mut history).is_err());
        circle["height"] = json!(480);
        let edit = serde_json::from_value(circle).unwrap();
        Command::Edit { edit }.apply(&mut history).unwrap();
        let edit = Edit::SetText {
            auto_size: None,
            id: "b".into(),
            text: "invalid".into(),
            runs: None,
            size: None,
        };
        assert!(Command::Edit { edit }.apply(&mut history).is_err());
    }
}
