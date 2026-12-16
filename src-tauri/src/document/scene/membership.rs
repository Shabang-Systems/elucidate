use super::{
    Content, Point, Scene,
    flex::{Direction, Sizing},
};
use std::sync::Arc;

impl Scene {
    pub(super) fn has_ancestor(&self, id: &str, mut matches: impl FnMut(&str) -> bool) -> bool {
        let mut next = self.objects.get(id).and_then(|o| o.frame.as_deref());
        while let Some(key) = next {
            if matches(key) {
                return true;
            }
            next = self.objects.get(key).and_then(|o| o.frame.as_deref());
        }
        false
    }

    pub(super) fn place(
        &mut self,
        id: &str,
        origin: Point,
        pointer: Point,
        absolute: bool,
    ) -> Result<(), &'static str> {
        let slide = self
            .order
            .iter()
            .rev()
            .find(|key| self.slides[*key].contains(pointer))
            .cloned();
        let incoming = self.objects.get(id).ok_or("unknown_object")?;
        let inserting_frame = matches!(incoming.content, Content::Frame { .. });
        let target = self
            .object_order
            .iter()
            .rev()
            .take_while(|_| !absolute)
            .find_map(|key| {
                let object = &self.objects[key];
                let Content::Frame { .. } = &object.content else {
                    return None;
                };
                if key == id || self.has_ancestor(key, |ancestor| ancestor == id) {
                    return None;
                }
                let p = self.world_origin(object, Point::default());
                if !(pointer.x >= p.x
                    && pointer.y >= p.y
                    && pointer.x < p.x + object.width
                    && pointer.y < p.y + object.height)
                {
                    return None;
                }
                // An edge drop promotes the destination exactly one level.
                if inserting_frame
                    && let Some(parent) = object.frame.as_ref()
                    && let Content::Frame { layout } = &self.objects[parent].content
                {
                    let (along, length) = match layout.direction {
                        Direction::Row => (pointer.x - p.x, object.width),
                        Direction::Column => (pointer.y - p.y, object.height),
                    };
                    if along.min(length - along) < (length * 0.15).min(48.) {
                        return Some(parent);
                    }
                }
                Some(key)
            })
            .and_then(|key| {
                let object = &self.objects[key];
                let Content::Frame { layout } = &object.content else {
                    return None;
                };
                Some((
                    key.clone(),
                    layout.direction,
                    object.parent.clone(),
                    layout.wrap,
                    layout.mirror[usize::from(layout.direction == Direction::Column)],
                ))
            });
        let parent = target.as_ref().map(|t| t.2.clone()).unwrap_or(slide);
        let base = parent
            .as_ref()
            .map(|s| self.slides[s].origin)
            .unwrap_or_default();
        let local = Point {
            x: origin.x - base.x,
            y: origin.y - base.y,
        };
        if !local.valid() {
            return Err("invalid_position");
        }
        if let Some((key, direction, _, wrap, reversed)) = &target {
            self.object_order.retain(|k| k != id);
            // Choose the nearest flex line before comparing along the main axis.
            let row = *direction == Direction::Row;
            let x = pointer.x - base.x;
            let y = pointer.y - base.y;
            let siblings = self
                .object_order
                .iter()
                .enumerate()
                .filter_map(|(i, other)| {
                    let o = &self.objects[other];
                    if o.frame.as_ref() != Some(key) {
                        return None;
                    }
                    let (main, cross, size) = if row {
                        (o.local.x + o.width / 2. - x, y - o.local.y, o.height)
                    } else {
                        (o.local.y + o.height / 2. - y, x - o.local.x, o.width)
                    };
                    let distance = if *wrap {
                        (-cross).max(cross - size).max(0.)
                    } else {
                        0.
                    };
                    Some((i, main, distance))
                });
            let nearest = siblings
                .clone()
                .map(|(_, _, d)| d)
                .fold(f64::INFINITY, f64::min);
            let mut before = self.object_order.len();
            for (i, main, d) in siblings {
                if d > nearest {
                    continue;
                }
                if if *reversed { main < 0. } else { main > 0. } {
                    before = i;
                    break;
                }
                before = i + 1;
            }
            self.object_order.insert(before, id.to_owned());
        }
        let object = Arc::make_mut(self.objects.get_mut(id).ok_or("unknown_object")?);
        object.parent = parent;
        object.local = local;
        object.frame = target.map(|t| t.0);
        if object.frame.is_some() {
            object
                .sizing
                .get_or_insert_with(|| Sizing::new(object.width, object.height));
        } else {
            object.sizing = None;
        }
        Ok(())
    }
}
