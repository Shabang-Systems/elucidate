// Keep the wire format readable in both file-picker errors and editor alerts.
// The token is a slice of source. A zero-length token marks an insertion point.
pub(super) fn excerpt(file: &str, source: &str, token: &str, reason: &str) -> String {
    let start = token.as_ptr() as usize - source.as_ptr() as usize;
    let before = &source[..start];
    let line = before.bytes().filter(|&b| b == b'\n').count() + 1;
    let prefix = before.rsplit('\n').next().unwrap();
    let column = prefix.chars().count() + 1;
    let suffix = source[start..].split(['\n', '\r']).next().unwrap();

    // A minified deck can put the entire presentation on one line.
    let skip = column.saturating_sub(25);
    let left: String = prefix.chars().skip(skip).collect();
    let right: String = suffix.chars().take(60).collect();
    let leading = if skip > 0 { "…" } else { "" };
    let trailing = if right.len() < suffix.len() {
        "…"
    } else {
        ""
    };
    let padding = " ".repeat(leading.chars().count() + left.chars().count());
    let length = token
        .split(['\n', '\r'])
        .next()
        .unwrap()
        .chars()
        .take(60)
        .count()
        .max(1);
    let carets = "^".repeat(length);
    format!("{file}:{line}:{column}: {reason}\n{leading}{left}{right}{trailing}\n{padding}{carets}")
}

#[cfg(test)]
mod tests {
    use super::super::{Outline, Scene, Warp, sexp};
    use serde_json::Value;

    #[test]
    fn locate_invalid_tokens_without_matching_comments_or_other_lines() {
        let issue = sexp::decode::<Value>("; :version 1\r\n  :version 2").unwrap_err();
        assert_eq!(
            issue,
            "layout.lisp:2:3: missing opening parenthesis\n  :version 2\n  ^^^^^^^^"
        );
        let issue = sexp::decode::<Value>("(:a \"🥬\" :a 2)").unwrap_err();
        assert_eq!(
            issue,
            "layout.lisp:1:9: invalid or repeated key\n(:a \"🥬\" :a 2)\n        ^^"
        );
    }

    #[test]
    fn locate_missing_delimiters_and_named_files() {
        let issue = Warp::read("(:version 1\n:transitions ()").err().unwrap();
        assert_eq!(
            issue,
            "warp.lisp:2:16: missing closing parenthesis\n:transitions ()\n               ^"
        );
        let issue = Outline::parse("* Test\n:PROPERTIES:\n:ID: bad\n:END:", &Scene::default())
            .err()
            .unwrap();
        assert_eq!(issue, "slides.org:3:6: invalid UUID\n:ID: bad\n     ^^^");
    }

    #[test]
    fn bound_minified_source_excerpts() {
        let src = format!(
            "(:a \"{}\" :b invalid :c \"{}\")",
            "ó".repeat(5000),
            "a".repeat(5000)
        );
        let issue = sexp::decode::<Value>(&src).unwrap_err();
        assert!(issue.len() < 250);
        assert!(issue.contains("invalid :c"));
        assert!(issue.ends_with("^^^^^^^"));
    }
}
