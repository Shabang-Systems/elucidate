use super::{Change, Scene};
use serde::Deserialize;
use std::collections::{HashMap, HashSet};

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Stack {
    Backward,
    Forward,
    Back,
    Front,
}

impl Scene {
    // Reflow will expand the reordered siblings back into complete subtrees.
    pub(super) fn stack(
        &mut self,
        ids: Vec<String>,
        action: Stack,
    ) -> Result<Change, &'static str> {
        let mut selected: HashSet<_> = ids.into_iter().collect();
        if selected.is_empty() || selected.iter().any(|id| !self.objects.contains_key(id)) {
            return Err("invalid_selection");
        }
        let mut groups: HashMap<_, Vec<usize>> = HashMap::new();
        for (i, id) in self.object_order.iter().enumerate() {
            let o = &self.objects[id];
            if self.has_ancestor(id, |key| selected.contains(key)) {
                selected.remove(id);
            }
            groups
                .entry(o.frame.as_ref().or(o.parent.as_ref()))
                .or_default()
                .push(i);
        }
        for indices in groups.values_mut() {
            if matches!(action, Stack::Front | Stack::Forward) {
                indices.reverse();
            }
            if matches!(action, Stack::Back | Stack::Front) {
                let mut list: Vec<_> = indices
                    .iter()
                    .map(|&i| self.object_order[i].clone())
                    .collect();
                list.sort_by_key(|id| !selected.contains(id));
                for (&index, id) in indices.iter().zip(list) {
                    self.object_order[index] = id;
                }
            } else {
                for pair in indices.windows(2) {
                    let (a, b) = (pair[0], pair[1]);
                    if selected.contains(&self.object_order[b])
                        && !selected.contains(&self.object_order[a])
                    {
                        self.object_order.swap(a, b);
                    }
                }
            }
        }
        Ok(Change::ReorderObjects)
    }
}
