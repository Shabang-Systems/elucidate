use super::{Change, Scene};
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};
use uuid::Uuid;

impl Scene {
    // Groups describe selection, independently of the slide and flex hierarchies.
    pub(super) fn group(
        &mut self,
        id: String,
        ids: Vec<String>,
        scope: Option<String>,
    ) -> Result<Change, &'static str> {
        if id.len() != 36
            || Uuid::try_parse(&id).is_err()
            || self.objects.contains_key(&id)
            || self.slides.contains_key(&id)
            || self.objects.values().any(|o| o.groups.contains(&id))
        {
            return Err("invalid_group_id");
        }
        let selected: HashSet<_> = ids.iter().collect();
        let mut units = HashSet::new();
        let mut depth = 0;
        for key in &ids {
            let object = self.objects.get(key).ok_or("unknown_object")?;
            if let Some(parent) = &scope {
                depth = object
                    .groups
                    .iter()
                    .position(|g| g == parent)
                    .ok_or("outside_group")?
                    + 1;
            }
            units.insert(object.groups.get(depth).unwrap_or(key));
        }
        if units.len() < 2
            || self.objects.iter().any(|(key, o)| {
                !selected.contains(key) && o.groups.get(depth).is_some_and(|g| units.contains(g))
            })
        {
            return Err("invalid_group_selection");
        }
        for key in selected {
            Arc::make_mut(self.objects.get_mut(key).unwrap())
                .groups
                .insert(depth, id.clone());
        }
        Ok(Change::Group)
    }

    pub(super) fn ungroup(&mut self, id: &str) -> Result<Change, &'static str> {
        let mut found = false;
        for object in self.objects.values_mut() {
            if let Some(index) = object.groups.iter().position(|key| key == id) {
                Arc::make_mut(object).groups.remove(index);
                found = true;
            }
        }
        found.then_some(Change::Ungroup).ok_or("unknown_group")
    }

    // Dissolve a group when deletion leaves only one direct member.
    pub(super) fn prune_groups(&mut self) {
        let mut members = HashMap::new();
        for (key, object) in &self.objects {
            for (i, group) in object.groups.iter().enumerate() {
                members
                    .entry(group.clone())
                    .or_insert_with(HashSet::new)
                    .insert(object.groups.get(i + 1).unwrap_or(key));
            }
        }
        let empty: HashSet<_> = members
            .into_iter()
            .filter_map(|(id, ids)| (ids.len() < 2).then_some(id))
            .collect();
        if empty.is_empty() {
            return;
        }
        for object in self.objects.values_mut() {
            if object.groups.iter().any(|g| empty.contains(g)) {
                Arc::make_mut(object).groups.retain(|g| !empty.contains(g));
            }
        }
    }
}
