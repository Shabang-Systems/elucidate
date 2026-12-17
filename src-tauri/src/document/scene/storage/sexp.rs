// A data reader for Common Lisp property lists. No symbols are resolved or evaluated.
use super::diagnostic::excerpt;
use serde_json::{Map, Number, Value};
use std::str::Chars;

pub(super) fn decode<T: serde::de::DeserializeOwned>(source: &str) -> Result<T, String> {
    let mut reader = Reader {
        source,
        rest: source.chars(),
    };
    let data = reader.value(0)?;
    if reader.peek().is_some() {
        let start = reader.rest.as_str();
        reader.rest.next();
        return Err(reader.error(start, "expected a single property list"));
    }
    serde_json::from_value(data).map_err(|e| format!("layout.lisp: {e}"))
}

struct Reader<'a> {
    source: &'a str,
    rest: Chars<'a>,
}

impl Reader<'_> {
    fn error(&self, start: &str, message: &str) -> String {
        let token = &start[..start.len() - self.rest.as_str().len()];
        excerpt("layout.lisp", self.source, token, message)
    }

    fn peek(&mut self) -> Option<char> {
        loop {
            let c = self.rest.clone().next()?;
            if c == ';' {
                self.rest.by_ref().take_while(|c| *c != '\n').for_each(drop);
            } else if c.is_whitespace() {
                self.rest.next();
            } else {
                return Some(c);
            }
        }
    }

    fn more_items(&mut self) -> Result<bool, String> {
        match self.peek() {
            None => Err(self.error(self.rest.as_str(), "missing closing parenthesis")),
            Some(c) => Ok(c != ')'),
        }
    }

    fn atom(&mut self) -> String {
        let mut word = String::new();
        while let Some(c) = self.rest.clone().next() {
            if c.is_whitespace() || "();".contains(c) {
                break;
            }
            word.push(c);
            self.rest.next();
        }
        word
    }

    fn value(&mut self, depth: u8) -> Result<Value, String> {
        let next = self.peek();
        let start = self.rest.as_str();
        if depth > 48 {
            return Err(self.error(start, "nesting limit"));
        }
        match next.ok_or_else(|| self.error(start, "unexpected end"))? {
            ')' => {
                self.rest.next();
                Err(self.error(start, "unexpected closing parenthesis"))
            }
            '(' => {
                self.rest.next();
                let mut map = Map::new();
                let mut items = Vec::new();
                // UUIDs in embedded timelines are literal strings, never Lisp keywords.
                if self.peek() == Some('m') {
                    let start = self.rest.as_str();
                    if self.atom() != "map" {
                        return Err(self.error(start, "unknown map type"));
                    }
                    while self.more_items()? {
                        let start = self.rest.as_str();
                        let Value::String(key) = self.value(depth + 1)? else {
                            return Err(self.error(start, "expected map key"));
                        };
                        if map.contains_key(&key) {
                            return Err(self.error(start, "repeated map key"));
                        }
                        map.insert(key, self.value(depth + 1)?);
                    }
                    self.rest.next();
                    return Ok(Value::Object(map));
                }
                let plist = self.peek() == Some(':');
                while self.more_items()? {
                    if plist {
                        let start = self.rest.as_str();
                        if self.rest.next() != Some(':') {
                            return Err(self.error(start, "expected :key"));
                        }
                        let key = self.atom().to_lowercase();
                        let mut parts = key.split('-');
                        let mut name = parts.next().unwrap_or_default().to_string();
                        for part in parts {
                            let mut chars = part.chars();
                            name.extend(
                                chars
                                    .next()
                                    .ok_or_else(|| self.error(start, "invalid key"))?
                                    .to_uppercase(),
                            );
                            name.push_str(chars.as_str());
                        }
                        if name.is_empty() || map.contains_key(&name) {
                            return Err(self.error(start, "invalid or repeated key"));
                        }
                        map.insert(name, self.value(depth + 1)?);
                    } else {
                        items.push(self.value(depth + 1)?);
                    }
                }
                self.rest.next();
                Ok(if plist {
                    Value::Object(map)
                } else {
                    Value::Array(items)
                })
            }
            '"' => {
                self.rest.next();
                let mut text = String::new();
                while let Some(c) = self.rest.next() {
                    match c {
                        '"' => return Ok(Value::String(text)),
                        '\\' => text.push(
                            self.rest
                                .next()
                                .ok_or_else(|| self.error(start, "unfinished escape"))?,
                        ),
                        _ => text.push(c),
                    }
                }
                Err(self.error(start, "unterminated string"))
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
                    .map_err(|_| {
                        self.error(
                            start,
                            if number.starts_with(':') && depth == 0 {
                                "missing opening parenthesis"
                            } else {
                                "invalid data"
                            },
                        )
                    }),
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
                write(
                    v,
                    depth + 1,
                    out,
                    patch || key == "changes" || key == "animation",
                );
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
