// A data reader for Common Lisp property lists. No symbols are resolved or evaluated.
use serde_json::{Map, Number, Value};
use std::{iter::Peekable, str::Chars};

pub(super) fn decode<T: serde::de::DeserializeOwned>(source: &str) -> Result<T, String> {
    let mut reader = Reader(source.chars().peekable());
    let data = reader.value(0)?;
    if reader.peek().is_some() {
        return Err("layout.lisp: expected a single property list".into());
    }
    serde_json::from_value(data).map_err(|e| format!("layout.lisp: {e}"))
}

struct Reader<'a>(Peekable<Chars<'a>>);

impl Reader<'_> {
    fn peek(&mut self) -> Option<char> {
        loop {
            let c = *self.0.peek()?;
            if c == ';' {
                self.0.by_ref().take_while(|c| *c != '\n').for_each(drop);
            } else if c.is_whitespace() {
                self.0.next();
            } else {
                return Some(c);
            }
        }
    }

    fn atom(&mut self) -> String {
        let mut word = String::new();
        while let Some(&c) = self.0.peek() {
            if c.is_whitespace() || "();".contains(c) {
                break;
            }
            word.push(c);
            self.0.next();
        }
        word
    }

    fn value(&mut self, depth: u8) -> Result<Value, String> {
        if depth > 48 {
            return Err("layout.lisp: nesting limit".into());
        }
        match self.peek().ok_or("layout.lisp: unexpected end")? {
            '(' => {
                self.0.next();
                let mut map = Map::new();
                let mut items = Vec::new();
                // UUIDs in embedded timelines are literal strings, never Lisp keywords.
                if self.peek() == Some('m') {
                    if self.atom() != "map" {
                        return Err("layout.lisp: unknown map type".into());
                    }
                    while self.peek() != Some(')') {
                        let Value::String(key) = self.value(depth + 1)? else {
                            return Err("layout.lisp: expected map key".into());
                        };
                        if map.insert(key, self.value(depth + 1)?).is_some() {
                            return Err("layout.lisp: repeated map key".into());
                        }
                    }
                    self.0.next();
                    return Ok(Value::Object(map));
                }
                let plist = self.peek() == Some(':');
                while self.peek() != Some(')') {
                    if plist {
                        if self.0.next() != Some(':') {
                            return Err("layout.lisp: expected :key".into());
                        }
                        let key = self.atom().to_lowercase();
                        let mut parts = key.split('-');
                        let mut name = parts.next().unwrap_or_default().to_string();
                        for part in parts {
                            let mut chars = part.chars();
                            name.extend(
                                chars
                                    .next()
                                    .ok_or("layout.lisp: invalid key")?
                                    .to_uppercase(),
                            );
                            name.push_str(chars.as_str());
                        }
                        if name.is_empty() || map.insert(name, self.value(depth + 1)?).is_some() {
                            return Err(format!("layout.lisp: invalid or repeated :{key}"));
                        }
                    } else {
                        items.push(self.value(depth + 1)?);
                    }
                }
                self.0.next();
                Ok(if plist {
                    Value::Object(map)
                } else {
                    Value::Array(items)
                })
            }
            '"' => {
                self.0.next();
                let mut text = String::new();
                while let Some(c) = self.0.next() {
                    match c {
                        '"' => return Ok(Value::String(text)),
                        '\\' => text.push(self.0.next().ok_or("layout.lisp: unfinished escape")?),
                        _ => text.push(c),
                    }
                }
                Err("layout.lisp: unterminated string".into())
            }
            _ => match self.atom().to_ascii_lowercase().as_str() {
                "t" => Ok(Value::Bool(true)),
                "nil" => Ok(Value::Bool(false)),
                "null" => Ok(Value::Null),
                "empty-map" => Ok(Value::Object(Map::new())),
                number => number
                    .replace('d', "e")
                    .parse::<Number>()
                    .map(Value::Number)
                    .map_err(|_| format!("layout.lisp: invalid data {number:?}")),
            },
        }
    }
}

pub(super) fn encode<T: serde::Serialize>(data: &T) -> Result<String, String> {
    let mut out = String::new();
    write(
        &serde_json::to_value(data).map_err(|e| e.to_string())?,
        0,
        &mut out,
        false,
    );
    out.push('\n');
    Ok(out)
}

// A sparse transition patch distinguishes clearing a field from inheriting it.
fn write(value: &Value, depth: usize, out: &mut String, patch: bool) {
    let newline = |out: &mut String| {
        out.push('\n');
        out.push_str(&"  ".repeat(depth + 1));
    };
    match value {
        Value::Object(fields) if patch && fields.is_empty() => out.push_str("empty-map"),
        Value::Object(fields) if fields.keys().any(|key| uuid::Uuid::try_parse(key).is_ok()) => {
            out.push_str("(map");
            for (key, item) in fields {
                newline(out);
                write(&Value::String(key.clone()), depth + 1, out, patch);
                out.push(' ');
                write(item, depth + 1, out, patch);
            }
            out.push(')');
        }
        Value::Object(fields) => {
            out.push('(');
            let mut entries: Vec<_> = fields
                .iter()
                .filter(|(_, v)| patch || !v.is_null())
                .collect();
            let order = [
                "version",
                "viewport",
                "entries",
                "x",
                "y",
                "width",
                "height",
                "style",
                "arc",
                "closed",
                "nodes",
                "transitions",
                "duration",
                "ease",
            ];
            entries.sort_by_key(|(k, _)| order.iter().position(|p| p == k).unwrap_or(order.len()));
            for (i, (key, v)) in entries.into_iter().enumerate() {
                if i > 0 {
                    if depth == 0 || v.is_object() || v.is_array() {
                        newline(out);
                    } else {
                        out.push(' ');
                    }
                }
                out.push(':');
                for ch in key.chars() {
                    if ch.is_ascii_uppercase() {
                        out.push('-');
                    }
                    out.push(ch.to_ascii_lowercase());
                }
                out.push(' ');
                write(v, depth + 1, out, patch || key == "changes" || key == "animation");
            }
            out.push(')');
        }
        Value::Array(items) => {
            out.push('(');
            for (i, v) in items.iter().enumerate() {
                if i > 0 {
                    newline(out);
                }
                write(v, depth + 1, out, patch);
            }
            out.push(')');
        }
        Value::String(text) => {
            out.push('"');
            for ch in text.chars() {
                if matches!(ch, '"' | '\\') {
                    out.push('\\');
                }
                out.push(ch);
            }
            out.push('"');
        }
        Value::Bool(true) => out.push('t'),
        Value::Bool(false) => out.push_str("nil"),
        Value::Null => out.push_str("null"),
        Value::Number(n) => out.push_str(&n.to_string()),
    }
}
