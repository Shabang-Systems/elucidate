use super::diagnostic::excerpt;
use super::{
    super::animation::Animation,
    Content, Scene,
    comments::{Comments, commented, ignored},
    keyframes::{Heading, Timeline},
    kind::Kind,
    lists::{self, List},
    style::{Bullet, TextRun, markup},
};
use std::{
    collections::{HashMap, HashSet},
    fmt::Write,
};
use uuid::Uuid;

pub(super) const HEADER: &str = include_str!("org-header.org");

const EQUATION: (&str, &str) = (r"\begin{equation*}", r"\end{equation*}");
const SVG: (&str, &str) = ("#+begin_src svg", "#+end_src");
const HTML: (&str, &str) = ("#+begin_src html", "#+end_src");

#[derive(Default)]
pub(super) struct Outline {
    ids: HashSet<String>,
    pub animation: Animation,
    pub annotations: Comments,
    heading_position: usize,
    pub preamble: String,
    pub sections: Vec<Section>,
    pub generated: bool,
    pub canvas_id: Option<String>,
    pub originals: HashMap<String, (String, usize)>,
    pub copies: Vec<HashMap<String, String>>,
}

#[derive(Default)]
pub(super) struct Section {
    pub id: Option<String>,
    pub name: Option<String>,
    pub fields: Vec<Field>,
}

pub(super) struct Field {
    pub pdf: Option<String>,
    pub groups: Vec<String>,
    pub id: String,
    pub kind: Kind,
    pub frame: Option<String>,
    pub text: String,
    pub emphasis: Vec<TextRun>,
    pub bullet: Option<Bullet>,
}

pub(super) fn check_id(id: &str) -> Result<(), String> {
    if id.len() != 36 || Uuid::try_parse(id).is_err() {
        return Err(format!("Expected a hyphenated UUID, got {id:?}"));
    }
    Ok(())
}

pub(super) fn heading(line: &str) -> bool {
    line.starts_with('*') && line.trim_start_matches('*').starts_with(' ')
}

fn asset_link(line: &str, pdf: bool) -> Result<String, String> {
    line.trim()
        .strip_prefix("[[file:")
        .and_then(|s| s.strip_suffix("]]"))
        .filter(|s| super::valid_asset(s, pdf))
        .map(String::from)
        .ok_or_else(|| "slides.org: invalid asset link".into())
}
fn special(line: &str) -> bool {
    let plain = line.trim_start_matches(',');
    heading(plain) || plain.eq_ignore_ascii_case(":PROPERTIES:")
}

#[derive(Default, PartialEq)]
pub(super) struct Timing {
    pub delay: Option<String>,
    pub owner: Option<String>,
    appear: Option<String>,
}

struct Body<'a> {
    timing: Timing,
    pdf: Option<String>,
    groups: Vec<String>,
    id: Option<String>,
    canvas: bool,
    lines: Vec<&'a str>,
}

fn read_body<'a>(
    source: &'a str,
    lines: &mut std::iter::Peekable<impl Iterator<Item = &'a str>>,
) -> Result<Body<'a>, String> {
    let mut timing = Timing::default();
    let mut pdf = None;
    let mut id = None;
    let mut canvas = false;
    let mut groups = Vec::new();
    if lines
        .next_if(|l| l.eq_ignore_ascii_case(":PROPERTIES:"))
        .is_some()
    {
        loop {
            let line = lines.next().ok_or_else(|| {
                excerpt(
                    "slides.org",
                    source,
                    &source[source.len()..],
                    "missing :END:",
                )
            })?;
            if line.eq_ignore_ascii_case(":END:") {
                break;
            }
            let (key, value) = line
                .strip_prefix(':')
                .and_then(|l| l.split_once(':'))
                .ok_or_else(|| excerpt("slides.org", source, line, "malformed property"))?;
            if key.eq_ignore_ascii_case("ID") {
                check_id(value.trim())
                    .map_err(|_| excerpt("slides.org", source, value.trim(), "invalid UUID"))?;
            }
            let property = match key.to_ascii_uppercase().as_str() {
                "DELAY" => Some(&mut timing.delay),
                "OWNER" => Some(&mut timing.owner),
                "APPEAR" => Some(&mut timing.appear),
                _ => None,
            };
            if let Some(prop) = property
                && prop.replace(value.trim().to_owned()).is_none()
            {
                continue;
            }
            if key.eq_ignore_ascii_case("PDF") && pdf.is_none() {
                pdf = Some(asset_link(value, true)?);
                continue;
            }
            if key.eq_ignore_ascii_case("GROUPS") && groups.is_empty() {
                for group in value.split_whitespace() {
                    check_id(group)
                        .map_err(|_| excerpt("slides.org", source, group, "invalid UUID"))?;
                    groups.push(group.to_owned());
                }
                continue;
            }
            if key.eq_ignore_ascii_case("ELUCIDATE") && value.trim() == "canvas" && !canvas {
                canvas = true;
                continue;
            }
            if !key.eq_ignore_ascii_case("ID") || id.replace(value.trim().to_string()).is_some() {
                return Err(excerpt("slides.org", source, line, "unexpected property"));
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
        pdf,
        timing,
        groups,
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
        let (active, annotations) = Comments::split(source)?;
        let mut outline = Self {
            annotations,
            ..Self::default()
        };
        let mut lines = active.iter().copied().peekable();
        while let Some(&line) = lines.peek().filter(|line| !heading(line)) {
            if !line.trim().is_empty() && !line.trim_start().starts_with('#') {
                return Err(excerpt("slides.org", source, line, "expected * Title"));
            }
            writeln!(outline.preamble, "{line}").unwrap();
            lines.next();
        }
        // A plain outline may be saved repeatedly from a buffer that predates
        // ID insertion. Reuse slots only when the whole buffer is anonymous.
        let plain = !active.iter().any(|line| {
            line.get(..4)
                .is_some_and(|key| key.eq_ignore_ascii_case(":ID:"))
        });

        let mut frames: Vec<String> = vec![];
        let mut prior = &[][..];
        let mut cel = None;
        while let Some(title) = lines.next() {
            outline.heading_position += 1;
            // The drawer owns identity. Regenerate navigation after a copy or ID edit.
            let (title, target) = title
                .strip_suffix("][layout]]")
                .and_then(|s| s.rsplit_once(" [[file:layout.lisp::"))
                .map_or((title, None), |(name, id)| (name, Some(id)));
            let Body {
                pdf,
                id,
                canvas,
                groups,
                timing,
                lines: mut body,
            } = read_body(source, &mut lines)?;
            if pdf.is_some() && (title.starts_with("* ") || Heading::parse(title).is_some()) {
                return Err(excerpt(
                    "slides.org",
                    source,
                    title,
                    "PDF links belong on objects",
                ));
            }
            if title.starts_with("** ") || title.starts_with("* ") {
                cel = None;
            }
            if let Some(heading) = Heading::parse(title) {
                if canvas || !groups.is_empty() || timing.appear.is_some() {
                    return Err(excerpt(
                        "slides.org",
                        source,
                        title,
                        "invalid Keyframe drawer",
                    ));
                }
                frames.clear();
                let id = heading.insert(&mut outline, id, timing, plain.then_some(previous))?;
                outline.add_paragraphs(&body, None, Some(&id), prior)?;
                cel = Some(id);
                continue;
            }
            if timing.delay.is_some() || timing.owner.is_some() {
                return Err(excerpt(
                    "slides.org",
                    source,
                    title,
                    "DELAY and OWNER require a keyframe",
                ));
            }
            if let Some(name) = title.strip_prefix("* ") {
                let name = if commented(name.trim_start_matches(',')) {
                    name.strip_prefix(',').unwrap_or(name)
                } else {
                    name
                };
                if timing.appear.is_some() {
                    return Err(excerpt(
                        "slides.org",
                        source,
                        title,
                        "slides cannot have APPEAR",
                    ));
                }
                if !groups.is_empty() {
                    return Err(excerpt(
                        "slides.org",
                        source,
                        title,
                        "slides cannot be grouped",
                    ));
                }
                frames.clear();
                let id = if canvas {
                    if outline.canvas_id.is_some() {
                        return Err(excerpt("slides.org", source, title, "repeated canvas"));
                    }
                    let id = outline.identify(id, None)?;
                    outline.canvas_id = Some(id);
                    prior = &[];
                    None
                } else {
                    let key = previous.order.get(outline.sections.len()).filter(|_| plain);
                    prior = key.map_or(&[][..], |id| previous.slides[id].children.as_slice());
                    Some(outline.identify(id, key.cloned())?)
                };
                if !canvas {
                    outline.generated |= target != id.as_deref();
                }
                outline.sections.push(Section {
                    id,
                    name: (!matches!(name, "Slide" | "")).then(|| name.to_string()),
                    fields: vec![],
                });
                outline.add_paragraphs(&body, None, None, prior)?;
            } else {
                outline.generated |= target != id.as_deref();
                if canvas {
                    return Err(excerpt(
                        "slides.org",
                        source,
                        title,
                        "canvas must be a top-level heading",
                    ));
                }
                let stripped = title.trim_start_matches('*');
                let depth = title.len() - stripped.len() - 2 - usize::from(cel.is_some());
                let appear = timing
                    .appear
                    .or_else(|| if depth == 0 { cel.clone() } else { None });
                if depth > frames.len() || depth > 128 {
                    return Err(excerpt(
                        "slides.org",
                        source,
                        title,
                        "only Frames can contain objects",
                    ));
                }
                frames.truncate(depth);
                let label = stripped.trim();
                if label.starts_with("[[file:") {
                    return Err(excerpt(
                        "slides.org",
                        source,
                        title,
                        "use a shape heading with an ID",
                    ));
                }
                let kind = label.parse().unwrap_or_else(|_| {
                    body.insert(0, label);
                    outline.generated = true;
                    Kind::Text
                });
                if kind == Kind::Frame {
                    let frame = outline.add_field(
                        (id, groups, appear, pdf),
                        frames.last().cloned(),
                        kind,
                        String::new(),
                        prior,
                    )?;
                    outline.add_paragraphs(&body, Some(frame.clone()), None, prior)?;
                    frames.push(frame);
                    continue;
                }
                let text = match kind {
                    Kind::Image => asset_link(&body.join("\n"), false)?,
                    Kind::Html | Kind::Svg | Kind::Math => {
                        while body.last().is_some_and(|l| l.trim().is_empty()) {
                            body.pop();
                        }
                        let [start, lines @ .., end] = body.as_slice() else {
                            return Err(excerpt(
                                "slides.org",
                                source,
                                title,
                                "missing source block",
                            ));
                        };
                        if kind == Kind::Math && (start.trim(), end.trim()) == EQUATION {
                            lines.join("\n")
                        } else {
                            // Read older LaTeX source blocks with Org's comma escaping.
                            let begin = match kind {
                                Kind::Html => HTML.0,
                                Kind::Svg => SVG.0,
                                _ => "#+begin_src latex",
                            };
                            if !start.trim().eq_ignore_ascii_case(begin)
                                || !end.trim().eq_ignore_ascii_case("#+end_src")
                            {
                                return Err(excerpt(
                                    "slides.org",
                                    source,
                                    title,
                                    "invalid source block",
                                ));
                            }
                            lines
                                .iter()
                                .map(|line| {
                                    if line.trim_start_matches(',').starts_with("#+") {
                                        line.strip_prefix(',').unwrap_or(line)
                                    } else {
                                        *line
                                    }
                                })
                                .collect::<Vec<_>>()
                                .join("\n")
                        }
                    }
                    Kind::Text => body.join("\n"),
                    _ if body.iter().any(|line| !line.trim().is_empty()) => {
                        return Err(excerpt(
                            "slides.org",
                            source,
                            title,
                            "unexpected object body",
                        ));
                    }
                    _ => String::new(),
                };
                outline.add_field(
                    (id, groups, appear, pdf),
                    frames.last().cloned(),
                    kind,
                    text,
                    prior,
                )?;
            }
        }
        Ok(outline)
    }

    pub fn resolve(mut self) -> Result<Self, String> {
        // Copying an outline subtree must not link the copy back to the source group.
        let mut parents = HashMap::new();
        for field in self.sections.iter_mut().flat_map(|s| &mut s.fields) {
            let mut parent = None;
            for group in &mut field.groups {
                if let Some((_, batch)) = self.originals.get(&field.id) {
                    *group = self.copies[*batch]
                        .entry(group.clone())
                        .or_insert_with(|| Uuid::new_v4().to_string())
                        .clone();
                }
                if self.ids.contains(group)
                    || parents
                        .insert(group.clone(), parent)
                        .is_some_and(|p| p != parent)
                {
                    return Err("slides.org: inconsistent group membership".into());
                }
                parent = Some(group.as_str());
            }
        }
        if !self.copies.is_empty() {
            let remap = |id: &str, reference: &mut String| {
                if let Some((_, batch)) = self.originals.get(id)
                    && let Some(copy) = self.copies[*batch].get(reference)
                {
                    reference.clone_from(copy);
                }
            };
            let animation = &mut self.animation;
            for (object, key) in &mut animation.introduced {
                remap(object, key);
            }
            for (owner, sequence) in std::mem::take(&mut animation.sequences) {
                for frame in sequence {
                    let mut target = owner.clone();
                    remap(&frame.id, &mut target);
                    animation.sequences.entry(target).or_default().push(frame);
                }
            }
        }
        Ok(self)
    }

    fn add_paragraphs(
        &mut self,
        body: &[&str],
        frame: Option<String>,
        appear: Option<&str>,
        prior: &[String],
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
                (None, vec![], appear.map(String::from), None),
                frame.clone(),
                Kind::Text,
                block.join("\n"),
                prior,
            )?;
        }
        Ok(())
    }

    fn add_field(
        &mut self,
        (id, groups, appear, pdf): (Option<String>, Vec<String>, Option<String>, Option<String>),
        frame: Option<String>,
        kind: Kind,
        text: String,
        prior: &[String],
    ) -> Result<String, String> {
        let index = self
            .sections
            .last()
            .ok_or("slides.org: missing slide")?
            .fields
            .len();
        let id = self.identify(id, prior.get(index).cloned())?;
        if let Some(key) = appear {
            check_id(&key)?;
            self.animation.introduced.insert(id.clone(), key);
        }
        let (text, bullet) = if kind != Kind::Text {
            (text, None)
        } else if let Some(list) = List::parse(&text) {
            (list.text, Some(list.marker))
        } else if text.contains(',') {
            let unescaped = text
                .split('\n')
                .map(|line| {
                    if lists::item(line.trim_start_matches(',')).is_some()
                        || ignored(line.trim_start_matches(','))
                    {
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
        let (text, emphasis) = if kind == Kind::Text {
            markup::decode(&text)
        } else {
            (text, vec![])
        };
        self.sections.last_mut().unwrap().fields.push(Field {
            emphasis,
            pdf,
            groups,
            bullet,
            id: id.clone(),
            frame,
            kind,
            text,
        });
        Ok(id)
    }

    pub(super) fn identify(
        &mut self,
        id: Option<String>,
        fallback: Option<String>,
    ) -> Result<String, String> {
        let id = id.unwrap_or_else(|| {
            self.generated = true;
            let generated = fallback.unwrap_or_else(|| Uuid::new_v4().to_string());
            self.annotations.bind(self.heading_position, &generated);
            generated
        });
        check_id(&id)?;
        if !self.ids.insert(id.clone()) {
            let copy = Uuid::new_v4().to_string();
            self.generated = true;
            let batch = self
                .copies
                .iter()
                .position(|m| !m.contains_key(&id))
                .unwrap_or(self.copies.len());
            if batch == self.copies.len() {
                self.copies.push(HashMap::new());
            }
            self.copies[batch].insert(id.clone(), copy.clone());
            self.originals.insert(copy.clone(), (id, batch));
            self.ids.insert(copy.clone());
            return Ok(copy);
        }
        Ok(id)
    }
}

fn write_heading(
    out: &mut String,
    stars: &str,
    name: &str,
    id: &str,
    groups: &[String],
    appear: Option<&String>,
    pdf: Option<&String>,
) {
    let quote = if stars == "*" && commented(name.trim_start_matches(',')) {
        ","
    } else {
        ""
    };
    writeln!(
        out,
        "{stars} {quote}{name} [[file:layout.lisp::{id}][layout]]\n:PROPERTIES:\n:ID: {id}"
    )
    .unwrap();
    if let Some(key) = appear {
        writeln!(out, ":APPEAR: {key}").unwrap();
    }
    if !groups.is_empty() {
        writeln!(out, ":GROUPS: {}", groups.join(" ")).unwrap();
    }
    if let Some(src) = pdf {
        writeln!(out, ":PDF: [[file:{src}]]").unwrap();
    }
    out.push_str(":END:\n");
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
        let mut seen = HashSet::new();
        for (id, name, children) in self.sections(&canvas) {
            if self.canvas_id.as_deref() == Some(id) {
                writeln!(
                    out,
                    "* {name}\n:PROPERTIES:\n:ID: {id}\n:ELUCIDATE: canvas\n:END:"
                )
                .unwrap();
            } else {
                write_heading(&mut out, "*", name, id, &[], None, None);
            }
            let mut timeline = Timeline::new(self, id, children, &mut seen);
            let mut depths = HashMap::new();
            for child in children {
                let content = &self.objects[child].content;
                let label = Kind::from(content).label();
                let mut appear = self.animation.introduced.get(child);
                let mut depth = self.objects[child]
                    .frame
                    .as_ref()
                    .map_or(2, |id| depths[id] + 1);
                if depth == 2 && appear.is_none() {
                    timeline.active = None;
                }
                if depth == 2
                    && let Some(key) = appear
                    && timeline.write_through(&mut out, Some(key))
                {
                    depth += 1;
                    appear = None;
                }
                depths.insert(child, depth);
                let stars = "*".repeat(depth);
                write_heading(
                    &mut out,
                    &stars,
                    label,
                    child,
                    &self.objects[child].groups,
                    appear,
                    self.objects[child].pdf.as_ref(),
                );
                if let Content::Image { src, .. } = content {
                    writeln!(out, "[[file:{src}]]").unwrap();
                }
                let block = match content {
                    Content::Html { source } => Some((source, HTML)),
                    Content::Svg { source } => Some((source, SVG)),
                    Content::Math { source, .. } => Some((source, EQUATION)),
                    _ => None,
                };
                if let Some((source, (begin, end))) = block {
                    writeln!(out, "{begin}").unwrap();
                    for line in source.split('\n') {
                        if special(line)
                            || (end == "#+end_src"
                                && line.trim_start_matches(',').starts_with("#+"))
                        {
                            out.push(',');
                        }
                        writeln!(out, "{line}").unwrap();
                    }
                    writeln!(out, "{end}").unwrap();
                }
                if let Content::Text { text, .. } = content {
                    let typography = self.objects[child]
                        .style
                        .as_ref()
                        .and_then(|style| style.typography.as_ref());
                    let marker = typography.and_then(|t| t.bullet).unwrap_or(Bullet::None);
                    let marked = typography
                        .and_then(|t| markup::encode(text, &t.runs).map(|(source, _)| source));
                    let mut counters = Vec::new();
                    for line in marked.as_deref().unwrap_or(text).split('\n') {
                        let escape = marked.is_none() && markup::needs_escape(line);
                        if marker != Bullet::None {
                            let body = line.trim_start_matches('\t');
                            let depth = line.len() - body.len();
                            let quote = if escape { "," } else { "" };
                            if marker == Bullet::Number {
                                counters.resize(depth + 1, 0usize);
                                counters[depth] += 1;
                                writeln!(
                                    out,
                                    "{}{}. {quote}{body}",
                                    "   ".repeat(depth),
                                    counters[depth]
                                )
                                .unwrap();
                            } else {
                                writeln!(out, "{}- {quote}{body}", "  ".repeat(depth)).unwrap();
                            }
                            continue;
                        }
                        if special(line)
                            || ignored(line.trim_start_matches(','))
                            || lists::item(line.trim_start_matches(',')).is_some()
                        {
                            out.push(',');
                        }
                        if escape {
                            out.push(',');
                        }
                        writeln!(out, "{line}").unwrap();
                    }
                }
            }
            timeline.write_through(&mut out, None);
        }
        out
    }
}
