use super::{Change, Content, Object, Scene};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use taffy::prelude::*;

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Mode {
    #[default]
    Fill,
    Hug,
    Fixed,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Sizing {
    pub width: Mode,
    pub height: Mode,
    pub basis_width: f64,
    pub basis_height: f64,
    pub weight: f64,
    pub margin: [f64; 4],
}

impl Sizing {
    pub fn new(width: f64, height: f64) -> Self {
        Self {
            width: Mode::Fill,
            height: Mode::Fill,
            basis_width: width,
            basis_height: height,
            weight: 1.,
            margin: [0.; 4],
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Direction {
    #[default]
    Row,
    Column,
}
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Align {
    Start,
    Center,
    End,
    #[default]
    Stretch,
}
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Justify {
    #[default]
    Start,
    Center,
    End,
    SpaceBetween,
    SpaceAround,
    SpaceEvenly,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Flex {
    pub direction: Direction,
    justify: Justify,
    align: Align,
    pub wrap: bool,
    pub(super) mirror: [bool; 2],
    pub(super) gap_x: f64,
    pub(super) gap_y: f64,
    pub(super) padding: [f64; 4],
    clip: bool,
    pub(super) radius: f64,
}

impl Flex {
    // Feed Taffy logical insets. Reflow reflects the solved child positions.
    fn logical(&self, mut edges: [f64; 4]) -> [f64; 4] {
        if self.mirror[0] {
            edges.swap(1, 3);
        }
        if self.mirror[1] {
            edges.swap(0, 2);
        }
        edges
    }
}

impl Object {
    pub(super) fn layout_style(&self, parent: Option<&Flex>) -> Result<Style, &'static str> {
        let mut style = Style {
            size: Size {
                width: length(self.width as f32),
                height: length(self.height as f32),
            },
            min_size: Size::zero(),
            flex_shrink: 0.,
            ..Style::default()
        };
        if let Content::Frame { layout: f } = &self.content {
            if f.padding
                .iter()
                .chain([&f.gap_x, &f.gap_y, &f.radius])
                .any(|n| !(0.0..=1e6).contains(n))
            {
                return Err("invalid_spacing");
            }
            style.flex_direction = if f.direction == Direction::Row {
                FlexDirection::Row
            } else {
                FlexDirection::Column
            };
            style.justify_content = Some(match f.justify {
                Justify::Start => JustifyContent::FlexStart,
                Justify::Center => JustifyContent::Center,
                Justify::End => JustifyContent::FlexEnd,
                Justify::SpaceBetween => JustifyContent::SpaceBetween,
                Justify::SpaceAround => JustifyContent::SpaceAround,
                Justify::SpaceEvenly => JustifyContent::SpaceEvenly,
            });
            style.align_items = Some(match f.align {
                Align::Start => AlignItems::FlexStart,
                Align::Center => AlignItems::Center,
                Align::End => AlignItems::FlexEnd,
                Align::Stretch => AlignItems::Stretch,
            });
            style.flex_wrap = if f.wrap {
                FlexWrap::Wrap
            } else {
                FlexWrap::NoWrap
            };
            style.gap = Size {
                width: length(f.gap_x as f32),
                height: length(f.gap_y as f32),
            };
            let [top, right, bottom, left] = f.logical(f.padding).map(|n| length(n as f32));
            style.padding = Rect {
                top,
                right,
                bottom,
                left,
            };
        }
        if let Some(f) = parent {
            let s = self.sizing.as_ref().ok_or("missing_sizing")?;
            if [s.basis_width, s.basis_height, s.weight]
                .iter()
                .any(|v| !(0.001..=1e7).contains(v))
                || s.margin.iter().any(|n| !(0.0..=1e6).contains(n))
            {
                return Err("invalid_sizing");
            }
            let row = f.direction == Direction::Row;
            let [top, right, bottom, left] = f.logical(s.margin).map(|n| length(n as f32));
            style.margin = Rect {
                top,
                right,
                bottom,
                left,
            };
            let dimension = |mode: Mode, basis: f64| match mode {
                Mode::Fixed => length(basis as f32),
                Mode::Fill | Mode::Hug => auto(),
            };
            style.size = Size {
                width: dimension(s.width, s.basis_width),
                height: dimension(s.height, s.basis_height),
            };
            if (if row { s.width } else { s.height }) == Mode::Fill {
                style.flex_grow = s.weight as f32;
                style.flex_shrink = 1.;
                style.flex_basis = length(if f.wrap {
                    if row { s.basis_width } else { s.basis_height }
                } else {
                    0.
                } as f32);
            }
            let cross = if row { s.height } else { s.width };
            if cross == Mode::Fill {
                style.align_self = Some(AlignSelf::Stretch);
            } else if f.align == Align::Stretch {
                style.align_self = Some(AlignSelf::FlexStart);
            }
        }
        Ok(style)
    }
}

impl Scene {
    pub(super) fn equalize_children(&mut self, id: &str) -> Result<Change, &'static str> {
        let frame = self.objects.get(id).ok_or("unknown_object")?;
        let Content::Frame { layout } = &frame.content else {
            return Err("not_frame");
        };
        let row = layout.direction == Direction::Row;
        let insets = |[top, right, bottom, left]: [f64; 4]| {
            if row { left + right } else { top + bottom }
        };
        let mut available = if row { frame.width } else { frame.height } - insets(layout.padding);
        let mut ids = Vec::new();
        for key in &self.object_order {
            let child = &self.objects[key];
            if child.frame.as_deref() != Some(id) {
                continue;
            }
            available -= insets(child.sizing.as_ref().ok_or("missing_sizing")?.margin);
            ids.push(key);
        }
        if ids.len() < 2 {
            return Ok(Change::EqualizeChildren);
        }
        // Wrapped Fill uses the authored basis for line breaking. Start with
        // equal bases that fit this line and let flex grow share the remainder.
        let count = ids.len() as f64;
        let gap = if row { layout.gap_x } else { layout.gap_y };
        let basis = layout.wrap.then(|| {
            ((available - gap * (count - 1.)) / count)
                .floor()
                .clamp(0.001, 1e7)
        });
        for key in ids {
            let child = Arc::make_mut(self.objects.get_mut(key).ok_or("unknown_object")?);
            let sizing = child.sizing.as_mut().ok_or("missing_sizing")?;
            let (mode, size) = if row {
                (&mut sizing.width, &mut sizing.basis_width)
            } else {
                (&mut sizing.height, &mut sizing.basis_height)
            };
            *mode = Mode::Fill;
            sizing.weight = 1.;
            if let Some(basis) = basis {
                *size = basis;
            }
        }
        Ok(Change::EqualizeChildren)
    }
}
