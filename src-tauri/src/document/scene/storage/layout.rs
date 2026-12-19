use super::{
    Content, Document, Scene, Slide,
    layer::Layer,
    outline::{Outline, check_id},
};
use crate::document::{slide::Point, viewport::Viewport};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, sync::Arc};

// A Lisp association list keeps IDs case-sensitive and independent of stacking.
#[derive(Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub(super) struct Layout {
    version: u8,
    viewport: Viewport,
    pub(super) entries: Vec<(String, Layer)>,
}

impl From<&Document> for Layout {
    fn from(doc: &Document) -> Self {
        let scene = &doc.scene;
        let slides = scene.slides.iter().map(|(id, slide)| {
            (
                id.clone(),
                Layer {
                    opacity: (slide.opacity != 1.).then_some(slide.opacity),
                    gradient: slide.gradient.clone(),
                    background: slide.background.clone(),
                    x: Some(slide.origin.x),
                    y: Some(slide.origin.y),
                    width: Some(slide.width),
                    height: Some(slide.height),
                    ..Default::default()
                },
            )
        });
        let objects = scene.objects.iter().map(|(id, o)| {
            let mut layer = Layer {
                pdf_index: o.pdf_index,
                pdf_page: o.pdf_page,
                rotation: (o.playback.rotation != 0.).then_some(o.playback.rotation),
                opacity: (o.playback.opacity != 1.).then_some(o.playback.opacity),
                x: o.frame.is_none().then_some(o.local.x),
                y: o.frame.is_none().then_some(o.local.y),
                width: o.frame.is_none().then_some(o.width),
                height: o.frame.is_none().then_some(o.height),
                sizing: o.sizing.clone(),
                // Inferred defaults are written out for file editors. Preserve
                // an explicit assignment even when it has the same values.
                explicit_style: o.style.as_ref().is_some_and(|s| *s == (&o.content).into()),
                style: Some(o.style.clone().unwrap_or_else(|| (&o.content).into())),
                ..Default::default()
            };
            match &o.content {
                Content::Text { text, auto_size } => {
                    layer.auto_size = auto_size.then_some(true);
                    if let Some(t) = layer.style.as_mut().and_then(|s| s.typography.as_mut())
                        && let Some((_, runs)) = super::style::markup::encode(text, &t.runs)
                    {
                        t.runs = runs;
                    }
                }
                Content::Image { crop, path_crop, shear, tile, mirror, transpose, .. } => {
                    layer.tile = *tile;
                    layer.crop = *crop;
                    layer.path_crop = path_crop.then_some(true);
                    layer.shear = *shear;
                    layer.mirror = *mirror;
                    layer.transpose = transpose.then_some(true);
                }
                Content::Math { artwork, .. } => layer.artwork = artwork.clone(),
                Content::Frame { layout } => layer.layout = Some(layout.clone()),
                Content::Circle { arc } => layer.arc = *arc,
                Content::Path { nodes, closed, .. } => {
                    layer.nodes = Some(nodes.clone());
                    layer.closed = Some(*closed);
                }
                _ => {}
            }
            (id.clone(), layer)
        });
        let mut entries: Vec<_> = slides.chain(objects).collect();
        entries.sort_by(|a, b| a.0.cmp(&b.0));
        Self {
            version: 2,
            viewport: doc.viewport,
            entries,
        }
    }
}

impl Layout {
    pub fn runs(&self) -> impl Iterator<Item = (&str, &[super::style::TextRun])> {
        self.entries.iter().filter_map(|(id, layer)| {
            let runs = &layer.style.as_ref()?.typography.as_ref()?.runs;
            (!runs.is_empty()).then_some((id.as_str(), runs.as_slice()))
        })
    }

    // Only recognize a header produced by our own writer. Hand-edited plists
    // with different spacing or key order still go through the full decoder.
    pub(super) fn viewport_prefix(viewport: Viewport) -> Result<String, String> {
        let empty = Self {
            version: 2,
            viewport,
            entries: Vec::new(),
        }
        .source()?;
        empty
            .strip_suffix("())\n")
            .map(String::from)
            .ok_or_else(|| "layout.lisp: unexpected empty layout encoding".into())
    }

    pub fn source(&self) -> Result<String, String> {
        Ok(format!(
            "{}{}",
            include_str!("layout-header.lisp"),
            super::sexp::encode(self)?
        ))
    }

    pub fn document(&self, outline: &Outline) -> Result<Document, String> {
        if self.version != 2 || !self.viewport.valid() {
            return Err("layout.lisp: invalid version or viewport".into());
        }
        let mut layers = HashMap::new();
        for (id, layer) in &self.entries {
            check_id(id)?;
            if layers.insert(id, layer).is_some() {
                return Err(format!("layout.lisp: duplicate ID {id}"));
            }
        }
        let mut next_x = outline
            .sections
            .iter()
            .filter_map(|s| layers.get(s.id.as_ref()?))
            .map(|l| l.x.unwrap_or_default() + l.width.unwrap_or(Slide::WIDTH) + 120.)
            .fold(0., f64::max);
        let mut scene = Scene {
            canvas_id: outline.canvas_id.clone(),
            animation: outline.animation.clone(),
            ..Scene::default()
        };
        for (index, section) in outline.sections.iter().enumerate() {
            let mut children = vec![];
            let mut next_y = 96_f64;
            let mut pdf_indices = HashMap::new();
            for field in &section.fields {
                let source = outline
                    .originals
                    .get(&field.id)
                    .map_or(&field.id, |(source, _)| source);
                let layer = layers.get(source).copied();
                let mut object = field.object(layer, section.id.clone(), next_y)?;
                // An existing index is a stable source address, independent of later restacking.
                if let Some(src) = &field.pdf {
                    let ordinal = pdf_indices
                        .entry((src, object.pdf_page, field.groups.last()))
                        .or_insert(0);
                    object.pdf_index.get_or_insert(*ordinal);
                    *ordinal += 1;
                }
                if field.frame.is_none() {
                    next_y = next_y.max(object.local.y + object.height + 24.);
                }
                children.push(field.id.clone());
                scene.object_order.push(field.id.clone());
                scene.objects.insert(field.id.clone(), Arc::new(object));
            }
            if let Some(id) = &section.id {
                let origin = if let Some(l) = layers.get(id) {
                    if !Slide::valid_size(l.width.unwrap_or_default(), l.height.unwrap_or_default())
                    {
                        return Err(format!("layout.lisp: invalid slide size for {id}"));
                    }
                    Point {
                        x: l.x.unwrap_or_default(),
                        y: l.y.unwrap_or_default(),
                    }
                } else {
                    let x = next_x;
                    next_x += Slide::WIDTH + 120.;
                    Point { x, y: 0. }
                };
                let mut slide = Slide::new(origin);
                if let Some(layer) = layers.get(id) {
                    slide.width = layer.width.unwrap_or(slide.width);
                    slide.height = layer.height.unwrap_or(slide.height);
                }
                slide.opacity = layers.get(id).and_then(|l| l.opacity).unwrap_or(1.);
                if !(0.0..=1.0).contains(&slide.opacity) {
                    return Err("invalid_opacity".into());
                }
                slide.gradient = layers.get(id).and_then(|l| l.gradient.clone());
                slide.background = layers.get(id).and_then(|l| l.background.clone());
                if slide
                    .background
                    .as_deref()
                    .is_some_and(|c| !super::style::valid_color(c))
                {
                    return Err("invalid_background".into());
                }
                slide.name = section.name.clone();
                slide.children = children;
                scene.order.push(id.clone());
                scene.slides.insert(id.clone(), Arc::new(slide));
            } else if index + 1 < outline.sections.len() {
                scene.canvas_index = Some(index);
            }
        }
        scene.prune_groups();
        // Check the outline before pruning any stale transition targets.
        scene
            .validate_animation()
            .map_err(|e| format!("slides.org: {e}"))?;
        scene.reflow()?;
        Ok(Document {
            scene: Arc::new(scene),
            viewport: self.viewport,
        })
    }
}
