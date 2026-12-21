use super::Scene;
use serde::Serialize;
use serde_json::{Value, json};
use std::collections::HashMap;

#[derive(Serialize)]
pub(super) struct Selection {
    pub owner: String,
    pub index: usize,
    pub end: Option<usize>,
}

impl Selection {
    pub fn resolve(scene: &Scene, args: &[String]) -> Result<Self, String> {
        let selector = args.first().map_or("1", String::as_str);
        let owner = if let Ok(number) = selector.parse::<usize>() {
            number.checked_sub(1).and_then(|i| scene.order.get(i))
        } else if scene.slides.contains_key(selector) {
            Some(&args[0])
        } else {
            let mut matches = scene
                .order
                .iter()
                .filter(|id| scene.slides[*id].name.as_deref() == Some(selector));
            let found = matches.next();
            if matches.next().is_some() {
                return Err(format!(
                    "Several slides named {selector}. Use a slide number or UUID."
                ));
            }
            found
        }
        .ok_or_else(|| format!("Unknown slide: {selector}"))?;
        let builds = scene
            .animation
            .sequences
            .get(owner)
            .map_or(&[][..], Vec::as_slice);
        let build = |name: &str| {
            match name {
                "last" => Some(builds.len()),
                _ if name == owner => Some(0),
                _ => name
                    .parse::<usize>()
                    .ok()
                    .filter(|&i| i <= builds.len())
                    .or_else(|| builds.iter().position(|f| f.id == name).map(|i| i + 1)),
            }
            .ok_or_else(|| format!("Unknown build: {name}. Expected 0..{}", builds.len()))
        };
        let raw = args.get(1).map_or("0", String::as_str);
        let (index, end) = match raw.split_once("..") {
            Some((first, last)) => (build(first)?, Some(build(last)?)),
            None => (build(raw)?, None),
        };
        if end.is_some_and(|last| last < index) {
            return Err("Build ranges must run forward".into());
        }
        Ok(Self {
            owner: owner.clone(),
            index,
            end,
        })
    }

    pub fn status(&self, scene: &Scene) -> Result<Value, String> {
        let pose = scene.evaluate_at(&self.owner, self.index, 1., &HashMap::new())?;
        let ids = pose
            .object_order
            .iter()
            .filter(|id| pose.objects[*id].parent.as_ref() == Some(&self.owner));
        let objects: Vec<_> = ids
            .map(|id| {
                let mut object = json!(pose.objects[id]);
                object["id"] = json!(id);
                object
            })
            .collect();
        Ok(
            json!({"id":self.owner, "build":self.index, "slide":pose.slides[&self.owner], "objects":objects}),
        )
    }
}
