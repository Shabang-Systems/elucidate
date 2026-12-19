use serde_json::{Value, json};
use unicode_segmentation::UnicodeSegmentation;

struct Replacement {
    start: usize,
    tail: usize,
    end: usize,
}

pub(super) struct TextEdit<'a> {
    length: usize,
    sources: Vec<Option<usize>>,
    gaps: Vec<Replacement>,
    after: &'a str,
}

// Coordinates of unmatched intervals in the old and new sequences.
fn edit_gaps(
    left: &[&str],
    right: &[&str],
) -> Vec<(std::ops::Range<usize>, std::ops::Range<usize>)> {
    let prefix = left.iter().zip(right).take_while(|(x, y)| x == y).count();
    let suffix = left[prefix..]
        .iter()
        .rev()
        .zip(right[prefix..].iter().rev())
        .take_while(|(x, y)| x == y)
        .count();
    let (a, b) = (left.len() - suffix, right.len() - suffix);
    let mut gaps = Vec::new();
    let mut i = prefix;
    let mut j = prefix;
    let (mut old, mut new) = (prefix, prefix);
    let mut record = |x: usize, y: usize| {
        if x > old || y > new {
            gaps.push((old..x, new..y));
        }
        (old, new) = (x + 1, y + 1);
    };
    // Same bounded common subsequence and tie break as the preview.
    let width = b - j + 1;
    let cells = (a - i + 1).saturating_mul(width);
    if i < a && j < b && cells <= 1_000_000 {
        let mut lengths = vec![0u16; cells];
        for x in (i..a).rev() {
            for y in (j..b).rev() {
                let k = (x - i) * width + y - j;
                lengths[k] = if left[x] == right[y] {
                    1 + lengths[k + width + 1]
                } else {
                    lengths[k + width].max(lengths[k + 1])
                };
            }
        }
        let mut k = 0;
        while i < a && j < b {
            if left[i] == right[j] {
                record(i, j);
                i += 1;
                j += 1;
                k += width + 1;
            } else if lengths[k + width] >= lengths[k + 1] {
                i += 1;
                k += width;
            } else {
                j += 1;
                k += 1;
            }
        }
    }
    record(a, b);
    gaps
}

impl<'a> TextEdit<'a> {
    pub fn new(before: &str, after: &'a str) -> Self {
        let left: Vec<_> = before.graphemes(true).collect();
        let right: Vec<_> = after.graphemes(true).collect();
        let offsets = |glyphs: &[&str]| {
            let mut units = vec![0];
            for g in glyphs {
                units.push(units.last().unwrap() + g.encode_utf16().count());
            }
            units
        };
        let before_units = offsets(&left);
        let after_units = offsets(&right);
        let gaps = edit_gaps(&left, &right)
            .into_iter()
            .map(|(old, new)| Replacement {
                start: before_units[old.start],
                tail: before_units[old.end],
                end: after_units[new.end],
            })
            .collect();
        let rows: Vec<_> = before.split('\n').collect();
        let revised: Vec<_> = after.split('\n').collect();
        let mut sources = Vec::with_capacity(revised.len());
        let mut row = 0;
        for (old, new) in edit_gaps(&rows, &revised) {
            sources.extend((row..old.start).map(Some));
            row = old.end;
            let mut replaced = old;
            sources.extend(new.map(|_| replaced.next()));
        }
        sources.extend((row..rows.len()).map(Some));
        Self {
            length: *before_units.last().unwrap(),
            sources,
            gaps,
            after,
        }
    }

    fn boundary(&self, at: usize, opening: bool) -> usize {
        let n = self
            .gaps
            .partition_point(|g| g.start < at || (opening && g.tail == at));
        if n == 0 {
            return at;
        }
        let gap = &self.gaps[n - 1];
        gap.end.saturating_add(at.saturating_sub(gap.tail))
    }

    pub fn apply(&self, patch: &mut Value, update_runs: bool) {
        if let Some(rows) = patch.get_mut("paragraphs").and_then(Value::as_array_mut)
            && !rows.is_empty()
        {
            *rows = self
                .sources
                .iter()
                .map(|index| {
                    index
                        .and_then(|i| rows.get(i))
                        .cloned()
                        .unwrap_or_else(|| json!(1.))
                })
                .collect();
        }
        let shift = |runs: &mut Vec<Value>| {
            runs.retain_mut(|run| {
                let (Some(from), Some(to)) = (run["start"].as_u64(), run["end"].as_u64()) else {
                    return true;
                };
                let start = self.boundary(from as usize, true);
                let end = self.boundary(to as usize, false);
                run["start"] = json!(start);
                run["end"] = json!(end);
                start < end
            });
        };
        if update_runs
            && let Some(runs) = patch.pointer_mut("/style/typography/runs").and_then(Value::as_array_mut)
        {
            shift(runs);
        }
        if let Some(holds) = patch.pointer_mut("/timing/runHolds").and_then(Value::as_array_mut) {
            for hold in holds {
                if let Some(runs) = hold["runs"].as_array_mut() {
                    shift(runs);
                }
            }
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
        let (start, end) = if whole {
            (0, self.after.encode_utf16().count())
        } else {
            (self.boundary(from, true), self.boundary(to, false))
        };
        if !whole && !self.gaps.iter().any(|g| g.tail > from && g.start < to) {
            if start != from {
                let next: Vec<_> = offsets
                    .iter()
                    .filter_map(Value::as_u64)
                    .map(|n| n.saturating_sub(from as u64).saturating_add(start as u64))
                    .collect();
                steps["offsets"] = json!(next);
            }
            return;
        }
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
