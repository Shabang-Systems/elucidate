// Org punctuation is byte indexed. Browser selections count UTF-16 units.
use super::TextRun;
const MARKS: [char; 4] = ['*', '/', '_', '+'];

fn can_close(line: &str, i: usize) -> bool {
    line[..i]
        .chars()
        .next_back()
        .is_some_and(|p| !p.is_whitespace() && p != '\\')
        && line[i + 1..]
            .chars()
            .next()
            .is_none_or(|p| p.is_whitespace() || ".,:;!?'\")]}-".contains(p) || MARKS.contains(&p))
}

fn pairs(line: &str) -> Vec<(usize, usize, char)> {
    let mut stack = Vec::new();
    let mut pairs = Vec::new();
    let mut literal = None;
    // Only a complete code or verbatim span can hide subsequent emphasis.
    let last_close = ['=', '~'].map(|mark| {
        line.rmatch_indices(mark)
            .find(|(i, _)| can_close(line, *i))
            .map_or(0, |(i, _)| i)
    });
    for (i, c) in line.char_indices() {
        if !MARKS.contains(&c) && !matches!(c, '=' | '~') {
            continue;
        }
        let before = line[..i].chars().next_back();
        let after = line[i + 1..].chars().next();
        let close = can_close(line, i);
        if let Some(delimiter) = literal {
            if c == delimiter && close {
                literal = None;
            }
            continue;
        }
        if close
            && let Some(k) = stack
                .iter()
                .rposition(|&(m, start)| m == c && start + 1 < i)
        {
            pairs.push((stack[k].1, i, c));
            stack.truncate(k);
            continue;
        }
        if before.is_none_or(|p| p.is_whitespace() || "('\"[{-".contains(p) || MARKS.contains(&p))
            && after.is_some_and(|p| !p.is_whitespace())
        {
            if matches!(c, '=' | '~') {
                if last_close[usize::from(c == '~')] > i + 1 {
                    literal = Some(c);
                }
            } else {
                // A fresh opener supersedes a stray one, e.g. /usr/bin/env /here/.
                stack.retain(|&(mark, _)| mark != c);
                stack.push((c, i));
            }
        }
    }
    pairs
}

pub(in crate::document::scene) fn decode(source: &str) -> (String, Vec<TextRun>) {
    let mut text = String::with_capacity(source.len());
    let mut runs = Vec::new();
    let mut offset = 0;
    for (index, line) in source.split('\n').enumerate() {
        if index != 0 {
            text.push('\n');
            offset += 1;
        }
        let rest = line.trim_start_matches('\t');
        let indent = &line[..line.len() - rest.len()];
        text.push_str(indent);
        offset += indent.len();
        let line = rest;
        let plain = line.trim_start_matches(',');
        let mut edges = Vec::new();
        for (start, end, mark) in pairs(plain) {
            edges.extend([(start, mark), (end, mark)]);
        }
        if edges.is_empty() || plain != line {
            let value = if edges.is_empty() { line } else { &line[1..] };
            text.push_str(value);
            offset += value.encode_utf16().count();
            continue;
        }
        edges.sort_unstable();
        let mut active = TextRun::default();
        let mut prev = 0;
        for (i, mark) in edges {
            let span = &line[prev..i];
            text.push_str(span);
            let start = offset;
            offset += span.encode_utf16().count();
            if start < offset && active != TextRun::default() {
                runs.push(TextRun {
                    start,
                    end: offset,
                    ..active.clone()
                });
            }
            let flag = match mark {
                '*' => &mut active.bold,
                '/' => &mut active.italic,
                '_' => &mut active.underline,
                _ => &mut active.strikethrough,
            };
            *flag = flag.is_none().then_some(true);
            prev = i + 1;
        }
        text.push_str(&line[prev..]);
        offset += line[prev..].encode_utf16().count();
    }
    (text, runs)
}

// Split only at style boundaries. Layout still owns face, size and colour.
pub(in crate::document::scene) fn overlay(base: &mut Vec<TextRun>, marks: &[TextRun]) {
    if marks.is_empty() {
        return;
    }
    let mut edges: Vec<_> = base
        .iter()
        .chain(marks)
        .flat_map(|r| [r.start, r.end])
        .collect();
    edges.sort_unstable();
    edges.dedup();
    let mut a = base.iter().peekable();
    let mut b = marks.iter().peekable();
    let mut merged = Vec::new();
    for w in edges.windows(2) {
        let (start, end) = (w[0], w[1]);
        while a.next_if(|r| r.end <= start).is_some() {}
        while b.next_if(|r| r.end <= start).is_some() {}
        let old = a.peek().filter(|r| r.start <= start);
        let emphasis = b.peek().filter(|r| r.start <= start);
        if old.is_none() && emphasis.is_none() {
            continue;
        }
        let mut run = TextRun {
            start,
            end,
            ..old.copied().cloned().unwrap_or_default()
        };
        if let Some(m) = emphasis {
            run.bold = m.bold.or(run.bold);
            run.italic = m.italic.or(run.italic);
            run.underline = m.underline.or(run.underline);
            run.strikethrough = m.strikethrough.or(run.strikethrough);
        }
        merged.push(run);
    }
    *base = merged;
}

// Keep arbitrary mid-word selections and rich overrides in layout when Org
// cannot express the same selection. Never change the visible string.
pub(in crate::document::scene) fn encode(
    text: &str,
    runs: &[TextRun],
) -> Option<(String, Vec<TextRun>)> {
    if !runs
        .iter()
        .any(|r| [r.bold, r.italic, r.underline, r.strikethrough].contains(&Some(true)))
    {
        return None;
    }
    let mut out = String::new();
    let mut chars = text.chars();
    let mut offset = 0;
    let mut open = Vec::new();
    for run in runs {
        let flags = [run.bold, run.italic, run.underline, run.strikethrough];
        let next: Vec<_> = MARKS
            .into_iter()
            .zip(flags)
            .filter_map(|(m, v)| (v == Some(true)).then_some(m))
            .collect();
        let common = if run.start == offset {
            open.iter().zip(&next).take_while(|(a, b)| a == b).count()
        } else {
            0
        };
        out.extend(open.drain(common..).rev());
        for end in [run.start, run.end] {
            if end == run.end {
                out.extend(&next[common..]);
            }
            while offset < end {
                let c = chars.next()?;
                offset += c.len_utf16();
                out.push(c);
            }
        }
        open = next;
    }
    out.extend(open.into_iter().rev());
    out.extend(chars);
    let (decoded, styles) = decode(&out);
    if decoded != text || styles.is_empty() {
        return None;
    }
    let mut layout = runs.to_vec();
    for run in &mut layout {
        for flag in [
            &mut run.bold,
            &mut run.italic,
            &mut run.underline,
            &mut run.strikethrough,
        ] {
            if *flag == Some(true) {
                *flag = None;
            }
        }
    }
    layout.retain(|r| {
        *r != TextRun {
            start: r.start,
            end: r.end,
            ..Default::default()
        }
    });
    let mut restored = layout.clone();
    overlay(&mut restored, &styles);
    (restored == runs).then_some((out, layout))
}

pub(in crate::document::scene) fn needs_escape(line: &str) -> bool {
    !pairs(line.trim_start_matches('\t').trim_start_matches(',')).is_empty()
}
