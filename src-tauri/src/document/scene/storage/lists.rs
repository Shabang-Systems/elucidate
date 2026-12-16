use super::style::Bullet;

pub(super) struct Item<'a> {
    indent: usize,
    marker: Bullet,
    body: &'a str,
}

pub(super) fn item(line: &str) -> Option<Item<'_>> {
    let trimmed = line.trim_start_matches([' ', '\t']);
    let leading = &line[..line.len() - trimmed.len()];
    let indent = leading
        .bytes()
        .map(|ch| if ch == b'\t' { 2 } else { 1 })
        .sum();
    let (prefix, body) = trimmed.split_once([' ', '\t'])?;
    let marker = match prefix {
        "-" | "+" => Bullet::Disc,
        "*" if indent > 0 => Bullet::Disc,
        _ => {
            let digits = prefix.strip_suffix(['.', ')'])?;
            if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) {
                return None;
            }
            Bullet::Number
        }
    };
    Some(Item {
        indent,
        marker,
        body,
    })
}

pub(super) struct List {
    pub marker: Bullet,
    pub text: String,
}

impl List {
    pub fn parse(source: &str) -> Option<Self> {
        let mut lines = source.lines().filter(|line| !line.trim().is_empty());
        let first = item(lines.next()?)?;
        let marker = first.marker;
        let step = if marker == Bullet::Number { 3 } else { 2 };
        let mut levels = vec![0];
        let mut entries = Vec::new();
        for entry in std::iter::once(Some(first)).chain(lines.map(item)) {
            let entry = entry?;
            while levels.len() > 1 && levels[levels.len() - 1] > entry.indent {
                levels.pop();
            }
            let mut column = levels[levels.len() - 1];
            while column < entry.indent {
                // Preserve repeated Tab even if intermediate levels are empty.
                column = if entry.indent % step == 0 && column % step == 0 {
                    column + step
                } else {
                    entry.indent
                };
                levels.push(column);
            }
            entries.push(format!("{}{}", "\t".repeat(levels.len() - 1), entry.body));
        }
        Some(Self {
            marker,
            text: entries.join("\n"),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_plain_and_numbered_org_items() {
        for input in ["- A\n  + B\n- C", "1. A\n   1) B\n2. C", "+ A\n\t* B\n+ C"] {
            assert_eq!(List::parse(input).unwrap().text, "A\n\tB\nC");
        }
        assert!(List::parse("A - B").is_none());
        assert!(List::parse("-1.25").is_none());
    }
}
