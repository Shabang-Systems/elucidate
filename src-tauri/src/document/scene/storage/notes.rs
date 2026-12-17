use super::{Scene, diagnostic::excerpt, outline::check_id};
use std::{collections::HashMap, sync::Arc};

pub(super) const HEADER: &str = "#+TITLE: Speaker notes\n";

// Quote top-level headings as Org does for literal content. Extra commas
// retain their original depth, including in pasted Org source.
fn heading(line: &str) -> bool {
    line.trim_start_matches(',').starts_with("* ")
}

impl Scene {
    pub(super) fn note_entries(&self) -> impl Iterator<Item = (&str, &str)> {
        self.order
            .iter()
            .filter_map(|id| Some((id.as_str(), self.slides[id].notes.as_deref()?)))
    }

    pub(super) fn notes_source(&self) -> String {
        let mut source = String::new();
        for (id, body) in self.note_entries() {
            if source.is_empty() {
                source.push_str(HEADER);
            }
            source.push_str(&format!("* [[id:{id}]]\n"));
            for line in body.split('\n') {
                if heading(line) {
                    source.push(',');
                }
                source.push_str(line);
                source.push('\n');
            }
        }
        source
    }

    pub(super) fn load_notes(
        &mut self,
        source: &str,
        copies: &[HashMap<String, String>],
        previous: &Scene,
    ) -> Result<bool, String> {
        let mut notes = HashMap::new();
        let mut current: Option<&mut String> = None;
        let mut changed = false;
        for line in source.lines() {
            let error = |reason: &str| excerpt("notes.org", source, line, reason);
            if line.starts_with("* ") {
                let id = line
                    .strip_prefix("* [[id:")
                    .and_then(|s| s.strip_suffix("]]"))
                    .ok_or_else(|| error("expected * [[id:UUID]]"))?;
                check_id(id).map_err(|e| error(&e))?;
                if !self.slides.contains_key(id) {
                    if !previous.slides.contains_key(id) {
                        return Err(error("unknown slide"));
                    }
                    changed = true;
                }
                if notes.insert(id, String::new()).is_some() {
                    return Err(error("duplicate slide"));
                }
                current = notes.get_mut(id);
            } else if let Some(body) = &mut current {
                body.push_str(if heading(line) { &line[1..] } else { line });
                body.push('\n');
            } else if !line.trim().is_empty() && line != HEADER.trim_end() {
                return Err(error("expected slide heading"));
            }
        }
        for (id, mut body) in notes {
            body.pop();
            if body.is_empty() {
                continue;
            }
            for batch in copies {
                if let Some(copy) = batch.get(id).and_then(|key| self.slides.get_mut(key)) {
                    Arc::make_mut(copy).notes = Some(body.clone());
                    changed = true;
                }
            }
            if let Some(slide) = self.slides.get_mut(id) {
                Arc::make_mut(slide).notes = Some(body);
            }
        }
        Ok(changed)
    }
}
