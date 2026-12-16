use super::{
    Content, Scene,
    kind::Kind,
    lists::{self, List},
    style::Bullet,
};
use std::{
    collections::{HashMap, HashSet},
    fmt::Write,
};
use uuid::Uuid;

pub(super) const HEADER: &str = include_str!("org-header.org");

#[derive(Default)]
pub(super) struct Outline {
    pub preamble: String,
    pub sections: Vec<Section>,
    pub generated: bool,
    pub canvas_id: Option<String>,
    pub copies: HashMap<String, String>,
}

#[derive(Default)]
pub(super) struct Section {
    pub id: Option<String>,
    pub name: Option<String>,
    pub fields: Vec<Field>,
}

pub(super) struct Field {
    pub id: String,
    pub kind: Kind,
    pub frame: Option<String>,
    pub text: String,
    pub bullet: Option<Bullet>,
}

pub(super) fn check_id(id: &str) -> Result<(), String> {
    if id.len() != 36 || Uuid::try_parse(id).is_err() {
        return Err(format!("Expected a hyphenated UUID, got {id:?}"));
    }
    Ok(())
}

fn heading(line: &str) -> bool {
    line.starts_with('*') && line.trim_start_matches('*').starts_with(' ')
}

fn special(line: &str) -> bool {
    let plain = line.trim_start_matches(',');
    heading(plain) || plain.eq_ignore_ascii_case(":PROPERTIES:")
}

struct Body<'a> {
    id: Option<String>,
    canvas: bool,
    lines: Vec<&'a str>,
}

fn read_body<'a>(lines: &mut std::iter::Peekable<std::str::Lines<'a>>) -> Result<Body<'a>, String> {
    let mut id = None;
    let mut canvas = false;
    if lines
        .next_if(|l| l.eq_ignore_ascii_case(":PROPERTIES:"))
        .is_some()
    {
        loop {
            let line = lines.next().ok_or("slides.org: missing :END:")?;
            if line.eq_ignore_ascii_case(":END:") {
                break;
            }
            let (key, value) = line
                .strip_prefix(':')
                .and_then(|l| l.split_once(':'))
                .ok_or("slides.org: malformed property")?;
            if key.eq_ignore_ascii_case("ELUCIDATE") && value.trim() == "canvas" && !canvas {
                canvas = true;
                continue;
            }
            if !key.eq_ignore_ascii_case("ID") || id.replace(value.trim().to_string()).is_some() {
                return Err(format!("slides.org: unexpected property {key}"));
            }
        }
    }
    let mut body = Vec::new();
    while let Some(line) = lines.next_if(|line| !heading(line)) {
        body.push(if special(line) {
            line.strip_prefix(',').unwrap_or(line)
        } else {
            line
        });
    }
    Ok(Body {
        id,
        canvas,
        lines: body,
    })
}

impl Outline {
    pub fn parse(source: &str, previous: &Scene) -> Result<Self, String> {
        if source.trim().is_empty() {
            return Err("slides.org is empty".into());
        }
        let mut outline = Self::default();
        let mut ids = HashSet::new();
        let mut lines = source.lines().peekable();
        while let Some(&line) = lines.peek().filter(|line| !heading(line)) {
            if !line.trim().is_empty() && !line.starts_with('#') {
                return Err("slides.org: expected * Title".into());
            }
            writeln!(outline.preamble, "{line}").unwrap();
            lines.next();
        }
        // A plain outline may be saved repeatedly from a buffer that predates
        // ID insertion. Reuse slots only when the whole buffer is anonymous.
        let plain = !source.lines().any(|line| {
            line.get(..4)
                .is_some_and(|key| key.eq_ignore_ascii_case(":ID:"))
        });

        let mut frames: Vec<String> = vec![];
        let mut prior = &[][..];
        while let Some(title) = lines.next() {
            // The drawer owns identity. Regenerate navigation after a copy or ID edit.
            let (title, target) = title
                .strip_suffix("][layout]]")
                .and_then(|s| s.rsplit_once(" [[file:layout.lisp::"))
                .map_or((title, None), |(name, id)| (name, Some(id)));
            if let Some(name) = title.strip_prefix("* ") {
                let Body {
                    id,
                    canvas,
                    lines: body,
                } = read_body(&mut lines)?;
                frames.clear();
                let id = if canvas {
                    if outline.canvas_id.is_some() {
                        return Err("slides.org: repeated canvas".into());
                    }
                    let id = outline.identify(id, None, &mut ids)?;
                    outline.canvas_id = Some(id);
                    prior = &[];
                    None
                } else {
                    let key = previous.order.get(outline.sections.len()).filter(|_| plain);
                    prior = key.map_or(&[][..], |id| previous.slides[id].children.as_slice());
                    Some(outline.identify(id, key.cloned(), &mut ids)?)
                };
                if !canvas {
                    outline.generated |= target != id.as_deref();
                }
                outline.sections.push(Section {
                    id,
                    name: (!matches!(name, "Slide" | "")).then(|| name.to_string()),
                    fields: vec![],
                });
                outline.add_paragraphs(&body, None, prior, &mut ids)?;
            } else {
                let Body {
                    id,
                    canvas,
                    lines: mut body,
                } = read_body(&mut lines)?;
                outline.generated |= target != id.as_deref();
                if canvas {
                    return Err("slides.org: canvas must be a top-level heading".into());
                }
                let stripped = title.trim_start_matches('*');
                let depth = title.len() - stripped.len() - 2;
                if depth > frames.len() || depth > 128 {
                    return Err("slides.org: only Frames can contain objects".into());
                }
                frames.truncate(depth);
                let label = stripped.trim();
                if label.starts_with("[[file:") {
                    return Err("slides.org: use a shape heading with an ID".into());
                }
                let kind = label.parse().unwrap_or_else(|_| {
                    body.insert(0, label);
                    outline.generated = true;
                    Kind::Text
                });
                if kind == Kind::Frame {
                    let frame = outline.add_field(
                        id,
                        frames.last().cloned(),
                        kind,
                        String::new(),
                        prior,
                        &mut ids,
                    )?;
                    outline.add_paragraphs(&body, Some(frame.clone()), prior, &mut ids)?;
                    frames.push(frame);
                    continue;
                }
                if kind != Kind::Text && body.iter().any(|line| !line.trim().is_empty()) {
                    return Err(format!("slides.org: unexpected text under {label}"));
                }
                outline.add_field(
                    id,
                    frames.last().cloned(),
                    kind,
                    body.join("\n"),
                    prior,
                    &mut ids,
                )?;
            }
        }
        Ok(outline)
    }

    fn add_paragraphs(
        &mut self,
        body: &[&str],
        frame: Option<String>,
        prior: &[String],
        ids: &mut HashSet<String>,
    ) -> Result<(), String> {
        let mut lines = body.iter().copied().peekable();
        while let Some(first) = lines.next() {
            if first.trim().is_empty() {
                continue;
            }
            let list = lists::item(first).is_some();
            let mut block = vec![first];
            while let Some(&line) = lines.peek() {
                if line.trim().is_empty() {
                    if !list {
                        break;
                    }
                    lines.next();
                    if lines.peek().is_some_and(|next| next.trim().is_empty()) {
                        break;
                    }
                    continue;
                }
                if lists::item(line).is_some() != list {
                    break;
                }
                block.push(line);
                lines.next();
            }
            self.add_field(
                None,
                frame.clone(),
                Kind::Text,
                block.join("\n"),
                prior,
                ids,
            )?;
        }
        Ok(())
    }

    fn add_field(
        &mut self,
        id: Option<String>,
        frame: Option<String>,
        kind: Kind,
        text: String,
        prior: &[String],
        ids: &mut HashSet<String>,
    ) -> Result<String, String> {
        let index = self
            .sections
            .last()
            .ok_or("slides.org: missing slide")?
            .fields
            .len();
        let id = self.identify(id, prior.get(index).cloned(), ids)?;
        let (text, bullet) = if let Some(list) = List::parse(&text) {
            (list.text, Some(list.marker))
        } else if text.contains(',') {
            let unescaped = text
                .split('\n')
                .map(|line| {
                    if lists::item(line.trim_start_matches(',')).is_some() {
                        line.strip_prefix(',').unwrap_or(line)
                    } else {
                        line
                    }
                })
                .collect::<Vec<_>>()
                .join("\n");
            (unescaped, None)
        } else {
            (text, None)
        };
        self.sections.last_mut().unwrap().fields.push(Field {
            bullet,
            id: id.clone(),
            frame,
            kind,
            text,
        });
        Ok(id)
    }

    fn identify(
        &mut self,
        id: Option<String>,
        fallback: Option<String>,
        ids: &mut HashSet<String>,
    ) -> Result<String, String> {
        let id = id.unwrap_or_else(|| {
            self.generated = true;
            fallback.unwrap_or_else(|| Uuid::new_v4().to_string())
        });
        check_id(&id)?;
        if !ids.insert(id.clone()) {
            let copy = Uuid::new_v4().to_string();
            self.generated = true;
            self.copies.insert(copy.clone(), id);
            ids.insert(copy.clone());
            return Ok(copy);
        }
        Ok(id)
    }
}

fn write_heading(out: &mut String, stars: &str, name: &str, id: &str) {
    writeln!(
        out,
        "{stars} {name} [[file:layout.lisp::{id}][layout]]\n:PROPERTIES:\n:ID: {id}\n:END:"
    )
    .unwrap();
}

impl Scene {
    pub(super) fn outline(&self, preamble: &str) -> String {
        let mut out = if preamble.is_empty() {
            HEADER
        } else {
            preamble
        }
        .to_owned();
        let canvas = self.canvas_children();
        for (id, name, children) in self.sections(&canvas) {
            if self.canvas_id.as_deref() == Some(id) {
                writeln!(
                    out,
                    "* {name}\n:PROPERTIES:\n:ID: {id}\n:ELUCIDATE: canvas\n:END:"
                )
                .unwrap();
            } else {
                write_heading(&mut out, "*", name, id);
            }
            let mut depths = HashMap::new();
            for child in children {
                let content = &self.objects[child].content;
                let label = Kind::from(content).label();
                let depth = self.objects[child]
                    .frame
                    .as_ref()
                    .map_or(2, |id| depths[id] + 1);
                depths.insert(child, depth);
                let stars = "*".repeat(depth);
                write_heading(&mut out, &stars, label, child);
                if let Content::Text { text, .. } = content {
                    let marker = self.objects[child]
                        .style
                        .as_ref()
                        .and_then(|style| style.typography.as_ref()?.bullet)
                        .unwrap_or(Bullet::None);
                    let mut counters = Vec::new();
                    for line in text.split('\n') {
                        if marker != Bullet::None {
                            let body = line.trim_start_matches('\t');
                            let depth = line.len() - body.len();
                            if marker == Bullet::Number {
                                counters.resize(depth + 1, 0usize);
                                counters[depth] += 1;
                                writeln!(out, "{}{}. {body}", "   ".repeat(depth), counters[depth])
                                    .unwrap();
                            } else {
                                writeln!(out, "{}- {body}", "  ".repeat(depth)).unwrap();
                            }
                            continue;
                        }
                        if special(line) || lists::item(line.trim_start_matches(',')).is_some() {
                            out.push(',');
                        }
                        writeln!(out, "{line}").unwrap();
                    }
                }
            }
        }
        out
    }
}
