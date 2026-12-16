use super::{Content, Point, Scene};
use std::{collections::HashMap, sync::Arc};
use taffy::prelude::*;

impl Scene {
    // Frame links encode immediate ownership. The slide index stays flat for hit testing.
    pub(super) fn reflow(&mut self) -> Result<(), &'static str> {
        let mut children: HashMap<String, Vec<String>> = HashMap::new();
        let mut roots = vec![];
        for id in &self.object_order {
            let object = &self.objects[id];
            if let Some(parent) = &object.frame {
                children.entry(parent.clone()).or_default().push(id.clone());
            } else {
                roots.push(id.clone());
            }
        }
        let mut order = Vec::with_capacity(self.objects.len());
        let mut stack: Vec<_> = roots.iter().rev().map(|id| (id, 0)).collect();
        while let Some((id, depth)) = stack.pop() {
            if depth > 128 {
                return Err("frame_depth");
            }
            order.push(id.clone());
            if let Some(items) = children.get(id) {
                if !matches!(self.objects[id].content, Content::Frame { .. }) {
                    return Err("invalid_frame");
                }
                stack.extend(items.iter().rev().map(|key| (key, depth + 1)));
            }
        }
        if order.len() != self.objects.len() {
            return Err("invalid_frame_tree");
        }
        let mut tree = TaffyTree::<String>::new();
        tree.disable_rounding();
        let mut nodes = HashMap::new();
        for id in order.iter().rev() {
            let o = &self.objects[id];
            if o.frame.is_none() && !matches!(o.content, Content::Frame { .. }) {
                continue;
            }
            let parent = o
                .frame
                .as_ref()
                .and_then(|p| match &self.objects[p].content {
                    Content::Frame { layout } => Some(layout),
                    _ => None,
                });
            let style = o.layout_style(parent)?;
            let node = if matches!(o.content, Content::Frame { .. }) {
                let list: Vec<_> = children
                    .get(id)
                    .into_iter()
                    .flatten()
                    .map(|key| nodes[key])
                    .collect();
                tree.new_with_children(style, &list)
            } else {
                tree.new_leaf_with_context(style, id.clone())
            }
            .map_err(|_| "invalid_frame_node")?;
            nodes.insert(id.clone(), node);
        }
        let mut membership: HashMap<String, Vec<String>> = HashMap::new();
        for id in &order {
            let obj = &self.objects[id];
            if let Some(parent) = &obj.frame {
                let container = &self.objects[parent];
                let Content::Frame { layout: frame } = &container.content else {
                    return Err("invalid_frame");
                };
                let parent = container.parent.clone();
                let layout = tree.layout(nodes[id]).map_err(|_| "invalid_layout")?;
                let mut local = Point {
                    x: container.local.x + layout.location.x as f64,
                    y: container.local.y + layout.location.y as f64,
                };
                let mut width = (layout.size.width as f64).max(0.001);
                let mut height = (layout.size.height as f64).max(0.001);
                if frame.mirror[0] {
                    local.x =
                        container.local.x + container.width - layout.location.x as f64 - width;
                }
                if frame.mirror[1] {
                    local.y =
                        container.local.y + container.height - layout.location.y as f64 - height;
                }
                if matches!(obj.content, Content::Circle { .. }) {
                    let d = width.min(height);
                    local.x += (width - d) / 2.;
                    local.y += (height - d) / 2.;
                    width = d;
                    height = d;
                }
                if !local.valid() || !width.is_finite() || !height.is_finite() {
                    return Err("invalid_layout");
                }
                if obj.local != local
                    || obj.parent != parent
                    || obj.width != width
                    || obj.height != height
                {
                    let target = Arc::make_mut(self.objects.get_mut(id).unwrap());
                    target.local = local;
                    target.parent = parent;
                    target.width = width;
                    target.height = height;
                }
            } else if let Some(root) = nodes.get(id) {
                tree.compute_layout_with_measure(
                    *root,
                    Size::MAX_CONTENT,
                    |known, available, _, context, _| {
                        let Some(key) = context else {
                            return Size::ZERO;
                        };
                        self.objects[&*key].measure(known, available)
                    },
                )
                .map_err(|_| "invalid_layout")?;
            }
            if let Some(slide) = &self.objects[id].parent {
                membership
                    .entry(slide.clone())
                    .or_default()
                    .push(id.clone());
            }
        }
        for (id, slide) in &mut self.slides {
            let items = membership.remove(id).unwrap_or_default();
            if items != slide.children {
                Arc::make_mut(slide).children = items;
            }
        }
        self.object_order = order;
        Ok(())
    }
}
