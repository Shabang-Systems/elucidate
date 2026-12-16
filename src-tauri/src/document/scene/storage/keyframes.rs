use super::{
    super::animation::Keyframe,
    Scene,
    outline::{Outline, Timing, check_id},
};
use std::{
    collections::{HashMap, HashSet},
    fmt::Write,
};

pub(super) struct Heading<'a> {
    name: &'a str,
    automatic: bool,
    target: Option<&'a str>,
}

impl<'a> Heading<'a> {
    pub fn parse(title: &'a str) -> Option<Self> {
        let label = title.strip_prefix("** Keyframe")?;
        if !label.is_empty() && !label.starts_with([':', ' ']) {
            return None;
        }
        let automatic = label.ends_with(":auto:");
        let label = label
            .strip_suffix(":auto:")
            .or_else(|| label.strip_suffix(":click:"))
            .unwrap_or(label)
            .trim_end();
        let (name, target) = label
            .strip_suffix("][warp]]")
            .and_then(|s| s.rsplit_once(" [[file:warp.lisp::"))
            .map_or((label, None), |(name, id)| (name, Some(id)));
        Some(Self {
            name: name.trim().trim_start_matches(':').trim(),
            automatic,
            target,
        })
    }

    pub fn insert(
        self,
        outline: &mut Outline,
        id: Option<String>,
        timing: Timing,
        previous: Option<&Scene>,
    ) -> Result<String, String> {
        let owner = timing
            .owner
            .or_else(|| outline.sections.last()?.id.clone())
            .ok_or("slides.org: Keyframe requires a slide or group")?;
        check_id(&owner)?;
        let index = outline.animation.sequences.get(&owner).map_or(0, Vec::len);
        let previous_key =
            previous.and_then(|scene| scene.animation.sequences.get(&owner)?.get(index));
        let id = outline.identify(id, previous_key.map(|k| k.id.clone()))?;
        outline.generated |= self.target != Some(&id);
        let delay = timing
            .delay
            .as_deref()
            .unwrap_or("0")
            .parse::<f64>()
            .map_err(|_| "slides.org: invalid DELAY")?;
        if !(0.0..=86400.0).contains(&delay) {
            return Err("slides.org: DELAY outside 0–86400 seconds".into());
        }
        outline
            .animation
            .sequences
            .entry(owner)
            .or_default()
            .push(Keyframe {
                id: id.clone(),
                name: self.name.to_owned(),
                automatic: self.automatic,
                delay,
            });
        Ok(id)
    }
}

// Resolve chronological headings against the existing stack order. If objects
// arrive out of order the writer can leave them in place with :APPEAR:.
pub(super) struct Timeline<'a> {
    steps: Vec<(Option<&'a String>, &'a Keyframe)>,
    positions: HashMap<&'a str, usize>,
    cursor: usize,
    pub active: Option<&'a str>,
}

impl<'a> Timeline<'a> {
    pub fn new(
        scene: &'a Scene,
        slide: &str,
        children: &'a [String],
        seen: &mut HashSet<&'a String>,
    ) -> Self {
        let sequences = &scene.animation.sequences;
        let mut steps = Vec::new();

        if let Some(frames) = sequences.get(slide) {
            steps.extend(frames.iter().map(|f| (None, f)));
        }
        for group in children.iter().flat_map(|id| &scene.objects[id].groups) {
            if seen.insert(group)
                && let Some(frames) = sequences.get(group)
            {
                steps.extend(frames.iter().map(|f| (Some(group), f)));
            }
        }
        let positions = steps
            .iter()
            .enumerate()
            .map(|(i, (_, frame))| (frame.id.as_str(), i))
            .collect();
        Self {
            steps,
            positions,
            cursor: 0,
            active: None,
        }
    }

    pub fn write_through(&mut self, out: &mut String, target: Option<&str>) -> bool {
        if target.is_some() && self.active == target {
            return true;
        }
        self.active = None;
        let end = match target {
            None => self.steps.len(),
            Some(key) => match self.positions.get(key) {
                Some(&i) if i >= self.cursor => i + 1,
                _ => return false,
            },
        };
        for &(owner, key) in &self.steps[self.cursor..end] {
            out.push_str("** Keyframe");
            if !key.name.is_empty() {
                write!(out, ": {}", key.name).unwrap();
            }
            let trigger = if key.automatic { "auto" } else { "click" };
            writeln!(
                out,
                " [[file:warp.lisp::{}][warp]] :{trigger}:\n:PROPERTIES:\n:ID: {}",
                key.id, key.id
            )
            .unwrap();
            if let Some(owner) = owner {
                writeln!(out, ":OWNER: {owner}").unwrap();
            }
            if key.delay != 0. {
                writeln!(out, ":DELAY: {}", key.delay).unwrap();
            }
            out.push_str(":END:\n");
            self.active = Some(&key.id);
        }
        self.cursor = end;
        target.is_some()
    }
}
