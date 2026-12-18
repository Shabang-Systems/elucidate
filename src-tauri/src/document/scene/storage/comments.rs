use super::outline::heading;
use std::{collections::HashMap, fmt::Write};

pub(super) fn commented(title: &str) -> bool {
    title.split_whitespace().next() == Some("COMMENT")
}

pub(super) fn ignored(line: &str) -> bool {
    let line = line.trim_start();
    line == "#"
        || line.starts_with("# ")
        || line.starts_with("#\t")
        || line.strip_prefix("#+").is_some_and(|key| {
            key.split_whitespace().next().is_some_and(|k| {
                k.contains(':')
                    || k.eq_ignore_ascii_case("begin_comment")
                    || k.eq_ignore_ascii_case("end_comment")
            })
        })
}

#[derive(Default)]
pub(super) struct Comments {
    by_id: HashMap<String, String>,
    trailing: String,
    before: HashMap<String, String>,
    pub inactive: std::collections::HashSet<String>,
}

fn drawer_id(line: &str) -> Option<&str> {
    line.get(..4)
        .filter(|key| key.eq_ignore_ascii_case(":ID:"))
        .map(|_| line[4..].trim())
}

impl Comments {
    // A handwritten heading has no UUID until its drawer is read or generated.
    pub(super) fn bind(&mut self, position: usize, id: &str) {
        let slot = position.to_string();
        for notes in [&mut self.by_id, &mut self.before] {
            if let Some(value) = notes.remove(&slot) {
                notes.entry(id.to_owned()).or_default().push_str(&value);
            }
        }
    }

    pub fn split(source: &str) -> Result<(Vec<&str>, Self), String> {
        let mut clean = Vec::new();
        let mut comments = Self::default();
        let mut lines = source.lines().peekable();
        let mut current = String::new();
        let mut position = 0;
        let mut literal = None;
        while let Some(line) = lines.next() {
            let trimmed = line.trim();
            if let Some(end) = literal {
                clean.push(line);
                if trimmed.eq_ignore_ascii_case(end) {
                    literal = None;
                }
                continue;
            }
            if heading(line) {
                let title = line.trim_start_matches('*');
                let depth = line.len() - title.len();
                if commented(title) {
                    let deeper = "*".repeat(depth + 1);
                    writeln!(comments.trailing, "{line}").unwrap();
                    while let Some(next) =
                        lines.next_if(|next| !heading(next) || next.starts_with(&deeper))
                    {
                        if let Some(id) = drawer_id(next) {
                            comments.inactive.insert(id.to_owned());
                        }
                        writeln!(comments.trailing, "{next}").unwrap();
                    }
                    continue;
                }
                position += 1;
                current = position.to_string();
                if !comments.trailing.is_empty() {
                    comments
                        .before
                        .insert(current.clone(), std::mem::take(&mut comments.trailing));
                }
            }
            if trimmed.eq_ignore_ascii_case("#+begin_comment") {
                let mut block = String::new();
                let mut subtree = false;
                writeln!(block, "{line}").unwrap();
                loop {
                    let next = lines.next().ok_or_else(|| {
                        super::diagnostic::excerpt(
                            "slides.org",
                            source,
                            line,
                            "missing #+end_comment",
                        )
                    })?;
                    subtree |= heading(next);
                    if subtree && let Some(id) = drawer_id(next) {
                        comments.inactive.insert(id.to_owned());
                    }
                    writeln!(block, "{next}").unwrap();
                    if next.trim().eq_ignore_ascii_case("#+end_comment") {
                        break;
                    }
                }
                // Keep hidden siblings between headings when the preceding text changes.
                if subtree {
                    comments.trailing.push_str(&block);
                } else {
                    comments
                        .by_id
                        .entry(current.clone())
                        .or_default()
                        .push_str(&block);
                }
                continue;
            }
            if position > 0 && ignored(line) {
                writeln!(comments.by_id.entry(current.clone()).or_default(), "{line}").unwrap();
                continue;
            }
            if trimmed
                .split_whitespace()
                .next()
                .is_some_and(|s| s.eq_ignore_ascii_case("#+begin_src"))
            {
                literal = Some("#+end_src");
            } else if trimmed == r"\begin{equation*}" {
                literal = Some(r"\end{equation*}");
            } else if let Some(id) = drawer_id(line) {
                comments.bind(position, id);
                current = id.to_owned();
            }
            clean.push(line);
        }
        Ok((clean, comments))
    }

    // Keep annotations outside the drawer and outside literal source blocks.
    pub fn restore(&mut self, org: String) -> String {
        // Blocks before the first heading have no object ID.
        let mut result = self.by_id.remove("").unwrap_or_default();
        result.reserve(org.len());
        let mut id = None;
        let mut start = 0;
        for line in org.lines() {
            if heading(line) {
                start = result.len();
            }
            writeln!(result, "{line}").unwrap();
            if let Some(key) = line.strip_prefix(":ID: ") {
                if let Some(subtree) = self.before.remove(key) {
                    result.insert_str(start, &subtree);
                }
                id = Some(key);
            }
            if line == ":END:"
                && let Some(key) = id.take()
                && let Some(notes) = self.by_id.remove(key)
            {
                result.push_str(&notes);
            }
        }
        for notes in self.by_id.values().chain(self.before.values()) {
            result.push_str(notes);
        }
        result.push_str(&self.trailing);
        result
    }
}
