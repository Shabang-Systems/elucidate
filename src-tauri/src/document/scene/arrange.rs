use super::{Change, Point, Scene};
use serde::Deserialize;
use std::collections::HashSet;
use std::sync::Arc;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Arrangement {
    Left,
    CenterX,
    Right,
    Top,
    CenterY,
    Bottom,
    SpaceX,
    SpaceY,
}

struct Span<'a> {
    id: &'a str,
    origin: Point,
    start: f64,
    size: f64,
}

impl Point {
    fn axis_mut(&mut self, vertical: bool) -> &mut f64 {
        if vertical { &mut self.y } else { &mut self.x }
    }
}

impl Scene {
    pub(super) fn arrange(
        &mut self,
        ids: &[String],
        action: Arrangement,
    ) -> Result<Change, &'static str> {
        use Arrangement::*;
        let vertical = matches!(action, Top | CenterY | Bottom | SpaceY);
        let spacing = matches!(action, SpaceX | SpaceY);
        if ids.is_empty()
            || (spacing && ids.len() < 3)
            || ids.iter().collect::<HashSet<_>>().len() != ids.len()
        {
            return Err("invalid_selection");
        }
        let fraction = match action {
            CenterX | CenterY => 0.5,
            Right | Bottom => 1.,
            _ => 0.,
        };
        if let [id] = ids {
            let object = self.objects.get_mut(id).ok_or("unknown_object")?;
            let frame = object
                .parent
                .as_ref()
                .and_then(|key| self.slides.get(key))
                .ok_or("missing_frame")?;
            let free = if vertical {
                frame.height - object.height
            } else {
                frame.width - object.width
            };
            *Arc::make_mut(object).local.axis_mut(vertical) = free * fraction;
            return Ok(Change::AlignObjects);
        }

        let mut spans = Vec::with_capacity(ids.len());
        for id in ids {
            let object = self.objects.get(id).ok_or("unknown_object")?;
            let size = if vertical {
                object.height
            } else {
                object.width
            };
            let origin = self.world_origin(object, Point::default());
            let start = if vertical { origin.y } else { origin.x };
            spans.push(Span {
                id,
                origin,
                start,
                size,
            });
        }

        let start = spans.iter().map(|s| s.start).fold(f64::INFINITY, f64::min);
        let end = spans
            .iter()
            .map(|s| s.start + s.size)
            .fold(f64::NEG_INFINITY, f64::max);
        let mut cursor = start;
        let gap = if spacing {
            spans.sort_by(|a, b| a.start.total_cmp(&b.start));
            (end - start - spans.iter().map(|s| s.size).sum::<f64>()) / (spans.len() - 1) as f64
        } else {
            0.
        };

        for span in spans {
            let target = if spacing {
                cursor
            } else {
                start + (end - start - span.size) * fraction
            };
            cursor += span.size + gap;
            if (target - span.start).abs() < 1e-9 {
                continue;
            }
            let mut origin = span.origin;
            *origin.axis_mut(vertical) = target;
            self.place_centered(span.id, origin)?;
        }
        Ok(if spacing {
            Change::DistributeObjects
        } else {
            Change::AlignObjects
        })
    }
}
