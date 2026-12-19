use super::{Change, Content, Point, Scene, flex::Mode, resize::Handle, style::Style};
use std::{collections::HashSet, sync::Arc};

impl Scene {
    pub(super) fn resize_group(
        &mut self,
        group: &str,
        handle: Handle,
        delta: Point,
        proportional: bool,
        scale: bool,
        single: bool,
    ) -> Result<Change, &'static str> {
        let mut members: HashSet<_> = if single {
            HashSet::from([group.to_owned()])
        } else {
            self.objects
                .iter()
                .filter(|(_, o)| o.groups.iter().any(|g| g == group))
                .map(|(id, _)| id.clone())
                .collect()
        };
        let [left, top, right, bottom] = self.selection_bounds(&members)?;
        let (hx, hy) = handle.direction();
        let (dx, dy) = (hx * (right - left), hy * (bottom - top));
        let (rx, ry) = if scale || proportional {
            // Project onto the diagonal through the fixed anchor.
            let ratio = 1. + (delta.x * dx + delta.y * dy) / (dx * dx + dy * dy);
            (ratio, ratio)
        } else {
            let ratio = |d: f64, span: f64| if span == 0. { 1. } else { 1. + d / span };
            (ratio(delta.x, dx), ratio(delta.y, dy))
        };
        if !rx.is_finite() || !ry.is_finite() || !delta.valid() {
            return Err("invalid_resize");
        }
        let (sx, sy) = (rx.abs().max(0.001), ry.abs().max(0.001));
        let (px, py) = ((left + right - dx) / 2., (top + bottom - dy) / 2.);
        let flip = [rx < 0. && hx != 0., ry < 0. && hy != 0.];
        for id in &self.object_order {
            let o = &self.objects[id];
            let nested = o.frame.as_ref().is_some_and(|f| members.contains(f));
            if !nested && !members.contains(id) {
                continue;
            }
            members.insert(id.clone());
            let p = self.world_origin(o, Point::default());
            let o = Arc::make_mut(self.objects.get_mut(id).unwrap());
            // Transform centers independently so circles can stay round while the group stretches.
            let x = p.x + o.width / 2. - px;
            let y = p.y + o.height / 2. - py;
            let circle = matches!(o.content, Content::Circle { .. });
            o.width *= if circle { sx.min(sy) } else { sx };
            o.height *= if circle { sx.min(sy) } else { sy };
            o.local.x += px + (if flip[0] { -sx } else { sx }) * x - o.width / 2. - p.x;
            o.local.y += py + (if flip[1] { -sy } else { sy }) * y - o.height / 2. - p.y;
            if !o.local.valid() || !o.width.is_finite() || !o.height.is_finite() {
                return Err("invalid_resize");
            }
            if let Some(s) = &mut o.sizing {
                if nested {
                    s.basis_width *= sx;
                    s.basis_height *= sy;
                    if scale {
                        s.margin = s.margin.map(|v| v * sx);
                    }
                } else {
                    s.width = Mode::Fixed;
                    s.height = Mode::Fixed;
                    s.basis_width = o.width;
                    s.basis_height = o.height;
                }
            }
            match &mut o.content {
                Content::Text { auto_size, .. } => *auto_size = false,
                Content::Image { tile: Some(tile), .. } if scale => {
                    tile.x *= sx;
                    tile.y *= sy;
                    tile.width *= sx;
                    tile.height *= sy;
                    if ![tile.x, tile.y, tile.width, tile.height].into_iter().all(f64::is_finite)
                        || tile.width <= 0. || tile.height <= 0.
                    {
                        return Err("invalid_tile_size");
                    }
                }
                Content::Frame { layout } => {
                    if scale {
                        layout.padding = layout.padding.map(|v| v * sx);
                        layout.gap_x *= sx;
                        layout.gap_y *= sy;
                        layout.radius *= sx;
                    }
                    for (axis, mirrored) in flip.iter().enumerate() {
                        layout.mirror[axis] ^= mirrored;
                    }
                }
                _ => {}
            }
            if scale {
                let default = Style::from(&o.content);
                let style = o.style.get_or_insert_with(|| default.clone());
                style.stroke_width = (style.stroke_width * sx).min(100.);
                style.radius = style.radius.map(|r| (r * sx).min(10000.));
                if let Some(t) = &mut style.typography {
                    t.size = (t.size * sx).clamp(1., 1024.);
                    t.letter_spacing = t.letter_spacing.map(|n| (n * sx).clamp(-1024., 1024.));
                    for run in &mut t.runs {
                        run.letter_spacing =
                            run.letter_spacing.map(|n| (n * sx).clamp(-1024., 1024.));
                        run.size = run.size.map(|n| (n * sx).clamp(1., 1024.));
                        run.stroke_width = run.stroke_width.map(|n| (n * sx).min(100.));
                    }
                    t.bullet_gap = t.bullet_gap.map(|v| (v * sx).min(1024.));
                }
                if *style == default {
                    o.style = None;
                }
            }
            for (axis, mirrored) in flip.iter().enumerate() {
                if *mirrored {
                    o.reflect(axis)?;
                }
            }
        }
        Ok(Change::ResizeObject)
    }
}
