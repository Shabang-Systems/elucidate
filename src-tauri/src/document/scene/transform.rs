use super::{Change, Content, Placement, Point, Scene, flex::Direction};
use serde::Deserialize;
use std::{collections::HashSet, mem::swap, sync::Arc};

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Transform {
    FlipX,
    FlipY,
    Left,
    Right,
}

impl Transform {
    fn insets(self, [top, right, bottom, left]: [f64; 4]) -> [f64; 4] {
        match self {
            Self::FlipX => [top, left, bottom, right],
            Self::FlipY => [bottom, right, top, left],
            Self::Left => [right, bottom, left, top],
            Self::Right => [left, top, right, bottom],
        }
    }
}

pub(super) fn bounds_of(boxes: impl Iterator<Item = (Point, f64, f64, f64)>) -> [f64; 4] {
    let (mut left, mut top, mut right, mut bottom) = (
        f64::INFINITY,
        f64::INFINITY,
        f64::NEG_INFINITY,
        f64::NEG_INFINITY,
    );
    for (p, width, height, angle) in boxes {
        let (sin, cos) = angle.to_radians().sin_cos();
        let w = cos.abs() * width + sin.abs() * height;
        let h = sin.abs() * width + cos.abs() * height;
        left = left.min(p.x + (width - w) / 2.);
        top = top.min(p.y + (height - h) / 2.);
        right = right.max(p.x + (width + w) / 2.);
        bottom = bottom.max(p.y + (height + h) / 2.);
    }
    [left, top, right, bottom]
}

impl Scene {
    pub(super) fn selection_bounds(&self, ids: &HashSet<String>) -> Result<[f64; 4], &'static str> {
        if ids.is_empty() {
            return Err("invalid_selection");
        }
        let boxes = ids
            .iter()
            .map(|id| {
                let o = self.objects.get(id).ok_or("unknown_object")?;
                let p = self.world_origin(o, Point::default());
                let angle = if matches!(o.content, Content::Circle { .. }) {
                    0.
                } else {
                    o.playback.rotation
                };
                Ok((p, o.width, o.height, angle))
            })
            .collect::<Result<Vec<_>, &'static str>>()?;
        Ok(bounds_of(boxes.into_iter()))
    }

    // Translation and rotation are deltas. Opacity sets a common value even for a mixed selection.
    pub(super) fn transform_selection(
        &mut self,
        ids: Vec<String>,
        field: Placement,
        value: f64,
    ) -> Result<Change, &'static str> {
        let mut selected: HashSet<_> = ids.into_iter().collect();
        let [left, top, right, bottom] = self.selection_bounds(&selected)?;
        let (sin, cos) = value.to_radians().sin_cos();
        for id in &self.object_order {
            let o = &self.objects[id];
            if o.frame.as_ref().is_some_and(|f| selected.contains(f)) {
                selected.insert(id.clone());
            }
            if !selected.contains(id) {
                continue;
            }
            let p = self.world_origin(o, Point::default());
            let o = Arc::make_mut(self.objects.get_mut(id).unwrap());
            match field {
                Placement::X => o.local.x += value,
                Placement::Y => o.local.y += value,
                Placement::Rotation => {
                    let dx = p.x + (o.width - left - right) / 2.;
                    let dy = p.y + (o.height - top - bottom) / 2.;
                    o.local.x += (cos - 1.) * dx - sin * dy;
                    o.local.y += sin * dx + (cos - 1.) * dy;
                    o.playback.rotation += value;
                }
                Placement::Opacity if (0.0..=1.).contains(&value) => o.playback.opacity = value,
                _ => return Err("invalid_placement"),
            }
            if !o.local.valid() || !o.playback.rotation.is_finite() {
                return Err("invalid_placement");
            }
        }
        Ok(Change::SetPlacement)
    }

    pub(super) fn transform(
        &mut self,
        ids: Vec<String>,
        action: Transform,
    ) -> Result<Change, &'static str> {
        use Transform::*;
        let mut selected: HashSet<_> = ids.into_iter().collect();
        let [left, top, right, bottom] = self.selection_bounds(&selected)?;
        let rotate = matches!(action, Left | Right);
        // A quarter turn is an axis swap followed by a world-space reflection.
        let axis = usize::from(matches!(action, FlipY | Left));
        for id in &self.object_order {
            let o = &self.objects[id];
            if o.frame
                .as_ref()
                .is_some_and(|parent| selected.contains(parent))
            {
                selected.insert(id.clone());
            }
            if !selected.contains(id) {
                continue;
            }
            let p = self.world_origin(o, Point::default());
            let mut dx = p.x + (o.width - left - right) / 2.;
            let mut dy = p.y + (o.height - top - bottom) / 2.;
            let o = Arc::make_mut(self.objects.get_mut(id).unwrap());
            let (w, h) = (o.width, o.height);
            if rotate {
                swap(&mut o.width, &mut o.height);
                if let Some(s) = &mut o.sizing {
                    swap(&mut s.width, &mut s.height);
                    swap(&mut s.basis_width, &mut s.basis_height);
                }
            }
            if let Some(s) = &mut o.sizing {
                s.margin = action.insets(s.margin);
            }
            let (old_x, old_y) = (dx, dy);
            if rotate {
                swap(&mut dx, &mut dy);
            }
            if axis == 0 {
                dx = -dx;
            } else {
                dy = -dy;
            }
            o.local.x += dx - old_x + (w - o.width) / 2.;
            o.local.y += dy - old_y + (h - o.height) / 2.;
            if !o.local.valid() {
                return Err("invalid_position");
            }
            match &mut o.content {
                Content::Path { nodes, .. } if rotate => {
                    for knot in nodes {
                        swap(&mut knot.anchor.x, &mut knot.anchor.y);
                        for h in knot.handle.iter_mut().chain(&mut knot.incoming) {
                            swap(&mut h.x, &mut h.y);
                        }
                    }
                }
                Content::Circle { arc: Some(arc) } if rotate => {
                    arc.start = 90. - arc.start;
                    arc.sweep = -arc.sweep;
                }
                Content::Text { .. } if rotate => {
                    let style = o
                        .style
                        .get_or_insert_with(|| super::style::Style::from(&o.content));
                    let t = style.typography.as_mut().ok_or("invalid_typography")?;
                    t.transpose = !t.transpose;
                    if let Some(mirror) = &mut t.mirror {
                        mirror.swap(0, 1);
                    }
                }
                Content::Frame { layout } => {
                    layout.padding = action.insets(layout.padding);
                    if rotate {
                        layout.direction = if layout.direction == Direction::Row {
                            Direction::Column
                        } else {
                            Direction::Row
                        };
                        swap(&mut layout.gap_x, &mut layout.gap_y);
                        layout.mirror.swap(0, 1);
                    }
                    layout.mirror[axis] = !layout.mirror[axis];
                }
                _ => {}
            }
            o.reflect(axis)?;
        }
        Ok(Change::TransformObjects)
    }
}
