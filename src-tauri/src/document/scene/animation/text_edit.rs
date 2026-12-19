use serde_json::{Value, json};
use unicode_segmentation::UnicodeSegmentation;

// Match the browser's grapheme boundaries while keeping saved offsets in UTF-16.
pub(super) struct TextEdit<'a> {
    length: usize,
    start: usize,
    tail: usize,
    end: usize,
    after: &'a str,
}

impl<'a> TextEdit<'a> {
    pub fn new(before: &str, after: &'a str) -> Self {
        let prefix: usize = before
            .graphemes(true)
            .zip(after.graphemes(true))
            .take_while(|(a, b)| a == b)
            .map(|(a, _)| a.len())
            .sum();
        let suffix: usize = before[prefix..]
            .graphemes(true)
            .rev()
            .zip(after[prefix..].graphemes(true).rev())
            .take_while(|(a, b)| a == b)
            .map(|(a, _)| a.len())
            .sum();
        Self {
            length: before.encode_utf16().count(),
            start: before[..prefix].encode_utf16().count(),
            tail: before[..before.len() - suffix].encode_utf16().count(),
            end: after[..after.len() - suffix].encode_utf16().count(),
            after,
        }
    }

    fn span(&self, from: usize, to: usize) -> (usize, usize) {
        let start = if from >= self.tail {
            from - self.tail + self.end
        } else if from <= self.start {
            from
        } else {
            self.end
        };
        let end = if to <= self.start {
            to
        } else if to >= self.tail {
            to - self.tail + self.end
        } else {
            self.end
        };
        (start, end)
    }

    pub fn apply(&self, patch: &mut Value, update_runs: bool) {
        if update_runs
            && let Some(runs) = patch
                .pointer_mut("/style/typography/runs")
                .and_then(Value::as_array_mut)
        {
            runs.retain_mut(|run| {
                let (Some(from), Some(to)) = (run["start"].as_u64(), run["end"].as_u64()) else {
                    return true;
                };
                let (start, end) = self.span(from as usize, to as usize);
                run["start"] = json!(start);
                run["end"] = json!(end);
                start < end
            });
        }
        let show = patch.get("show").is_some();
        let Some(timing) = patch.get_mut("timing").and_then(Value::as_object_mut) else {
            return;
        };
        let Some(steps) = timing.get_mut("textSteps") else {
            return;
        };
        let Some(offsets) = steps["offsets"].as_array() else {
            return;
        };
        let (Some(from), Some(to)) = (
            offsets.first().and_then(Value::as_u64),
            offsets.last().and_then(Value::as_u64),
        ) else {
            return;
        };
        let (from, to) = (from as usize, to as usize);
        let whole = show && from == 0 && to == self.length;
        if !whole && to <= self.start {
            return;
        }
        if !whole && from >= self.tail {
            let next: Vec<_> = offsets
                .iter()
                .filter_map(Value::as_u64)
                .map(|n| (n - self.tail as u64).saturating_add(self.end as u64))
                .collect();
            steps["offsets"] = json!(next);
            return;
        }
        let (start, end) = if whole {
            (0, self.after.encode_utf16().count())
        } else {
            self.span(from, to)
        };
        let slice = String::from_utf16_lossy(
            &self
                .after
                .encode_utf16()
                .skip(start)
                .take(end - start)
                .collect::<Vec<_>>(),
        );
        let mut next = Vec::new();
        let mut at = start;
        let mut in_word = false;
        for glyph in slice.graphemes(true) {
            let word = !glyph.trim().is_empty();
            if steps["unit"] == "character" || (word && !in_word) {
                next.push(if next.is_empty() { start } else { at });
            }
            at += glyph.encode_utf16().count();
            in_word = word;
        }
        if next.len() < 2 {
            timing.remove("textSteps");
        } else {
            let gap = steps["interval"].as_f64().unwrap_or_default() * (offsets.len() - 1) as f64
                / next.len() as f64;
            steps["interval"] = json!(gap.min(1. / (next.len() - 1) as f64));
            next.push(at);
            steps["offsets"] = json!(next);
        }
    }
}
