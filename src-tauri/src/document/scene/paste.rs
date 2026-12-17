use super::{Content, Scene, Slide, storage::valid_asset, style::valid_color};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

impl Scene {
    pub(super) fn fragment_ids(&self) -> HashSet<&String> {
        let tracks = &self.animation;
        self.slides
            .keys()
            .chain(self.objects.keys())
            .chain(self.canvas_id.iter())
            .chain(self.objects.values().flat_map(|o| &o.groups))
            .chain(tracks.sequences.values().flatten().map(|f| &f.id))
            .chain(tracks.slide_links.keys())
            .chain(tracks.handles.iter().map(|h| &h.id))
            .chain(tracks.transitions.values().flat_map(|step| {
                step.changes
                    .iter()
                    .filter_map(|(id, p)| p.get("widget").map(|_| id))
            }))
            .collect()
    }

    // Slide parent IDs may refer to the destination. Frames, groups and tracks
    // are self-contained so a clipboard cannot overwrite another owner's pose.
    pub(crate) fn validate_fragment(&mut self) -> Result<(), &'static str> {
        for (order, keys) in [
            (&self.order, self.slides.keys().collect::<HashSet<_>>()),
            (
                &self.object_order,
                self.objects.keys().collect::<HashSet<_>>(),
            ),
        ] {
            if order.len() != keys.len() || order.iter().collect::<HashSet<_>>() != keys {
                return Err("invalid_fragment_order");
            }
        }
        let ids = self.fragment_ids();
        if ids.is_empty()
            || ids
                .iter()
                .any(|id| id.len() != 36 || Uuid::try_parse(id).is_err())
        {
            return Err("invalid_fragment_id");
        }
        let mut children = HashMap::<_, Vec<_>>::new();
        let mut groups = HashMap::new();
        for id in &self.object_order {
            let object = &self.objects[id];
            if let Some(parent) = &object.parent {
                children.entry(parent).or_default().push(id);
            }
            if object.frame.as_ref().is_some_and(|f| {
                self.objects
                    .get(f)
                    .is_none_or(|frame| frame.parent != object.parent)
            }) {
                return Err("invalid_fragment_frame");
            }
            for (index, group) in object.groups.iter().enumerate() {
                let scope = (&object.parent, &object.frame, &object.groups[..index]);
                if self.slides.contains_key(group)
                    || self.objects.contains_key(group)
                    || groups.insert(group, scope).is_some_and(|old| old != scope)
                {
                    return Err("invalid_fragment_group");
                }
            }
            if object
                .pdf
                .as_ref()
                .is_some_and(|src| !valid_asset(src, true))
                || matches!(&object.content, Content::Math { artwork: Some(a), .. } if !a.valid())
            {
                return Err("invalid_asset");
            }
            object.resolved(serde_json::json!(object), false)?;
        }
        for (id, slide) in &self.slides {
            if self.objects.contains_key(id)
                || !slide.origin.valid()
                || !Slide::valid_size(slide.width, slide.height)
                || !(0.0..=1.).contains(&slide.opacity)
                || slide
                    .name
                    .as_ref()
                    .is_some_and(|n| n.contains(['\n', '\r']))
                || slide.background.as_deref().is_some_and(|c| !valid_color(c))
                || !slide
                    .children
                    .iter()
                    .eq(children.remove(id).unwrap_or_default())
            {
                return Err("invalid_fragment_slide");
            }
        }
        // Check for cycles before walking ancestors to resolve animation scopes.
        self.reflow()?;
        let tracks = self.animation.clone();
        self.prune_animation();
        if self.animation != tracks {
            return Err("invalid_fragment_scope");
        }
        self.validate_animation()
    }
}
