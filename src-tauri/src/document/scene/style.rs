mod fonts;
pub(super) use fonts::replace_fonts;
pub(super) mod markup;
mod template;
use super::{Content, Object};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct ColorStop {
    offset: f64,
    color: String,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(try_from = "GradientInput")]
pub(crate) struct Gradient {
    kind: String,
    color: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    angle: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    scaled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    ellipse: Option<[f64; 4]>,
    #[serde(skip_serializing_if = "Option::is_none")]
    focus: Option<[f64; 2]>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    stops: Vec<ColorStop>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct GradientInput {
    kind: String,
    color: String,
    angle: Option<f64>,
    scaled: Option<bool>,
    ellipse: Option<[f64; 4]>,
    focus: Option<[f64; 2]>,
    #[serde(default)]
    stops: Vec<ColorStop>,
}

impl TryFrom<GradientInput> for Gradient {
    type Error = &'static str;
    fn try_from(input: GradientInput) -> Result<Self, Self::Error> {
        if !matches!(
            input.kind.as_str(),
            "none" | "horizontal" | "vertical" | "diagonal" | "linear" | "radial"
        ) || !valid_color(&input.color)
            || input.angle.is_some_and(|a| !a.is_finite())
            || input.focus.is_some_and(|[x, y]| {
                input.kind != "radial" || !x.is_finite() || !y.is_finite() || x.hypot(y) > 1. + 1e-10
            })
            || input.ellipse.is_some_and(|e| {
                input.kind != "radial" || e.iter().any(|n| !n.is_finite()) || e[2] <= 0. || e[3] <= 0.
            })
            || input.stops.iter().any(|s| !(0.0..=1.0).contains(&s.offset) || !valid_color(&s.color))
            || input.stops.windows(2).any(|s| s[0].offset > s[1].offset)
        {
            return Err("invalid_gradient");
        }
        Ok(Self {
            kind: input.kind,
            color: input.color,
            angle: input.angle,
            scaled: input.scaled,
            ellipse: input.ellipse,
            focus: input.focus,
            stops: input.stops,
        })
    }
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Style {
    #[serde(skip_serializing_if = "Option::is_none")]
    blend: Option<Blend>,
    #[serde(skip_serializing_if = "Option::is_none")]
    effect: Option<Effect>,
    #[serde(skip_serializing_if = "Option::is_none")]
    repeat_count: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    repeat_x: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    repeat_y: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) radius: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    oval: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    grayscale: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    brightness: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    contrast: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    blur: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    effect_color: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    shadow_x: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    shadow_y: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    shadow_scale_x: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    shadow_scale_y: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    shadow_skew_x: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    shadow_skew_y: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    shadow_origin_x: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    shadow_origin_y: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    shadow_rotate: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    depth: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    gradient: Option<Gradient>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) start_cap: Option<Cap>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) end_cap: Option<Cap>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) start_cap_size: Option<CapSize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) end_cap_size: Option<CapSize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    background: Option<String>,
    fill: String,
    stroke: String,
    pub(super) stroke_width: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    stroke_join: Option<StrokeJoin>,
    #[serde(skip_serializing_if = "Option::is_none")]
    miter_limit: Option<f64>,
    pub(super) typography: Option<Typography>,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct Typography {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub(super) runs: Vec<TextRun>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) bullet: Option<Bullet>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) bullet_gap: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    bullet_align: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    bullet_font: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) mirror: Option<[bool; 2]>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub(super) transpose: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    underline: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    strikethrough: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    kerning: Option<bool>,
    pub(super) font: String,
    face: String,
    pub(super) size: f64,
    line_height: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) letter_spacing: Option<f64>,
    #[serde(rename = "fontWeight", skip_serializing_if = "Option::is_none")]
    font_weight: Option<f64>,
    #[serde(rename = "fontWidth", skip_serializing_if = "Option::is_none")]
    font_width: Option<f64>,
    align: String,
    vertical: String,
    casing: String,
}

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
enum StrokeJoin {
    Miter,
    Round,
    Bevel,
}

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) enum Cap {
    Flat,
    Round,
    Square,
    Arrow,
    Triangle,
    Stealth,
    Dot,
    Diamond,
}

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct CapSize {
    width: CapDimension,
    length: CapDimension,
}

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum CapDimension {
    Sm,
    Med,
    Lg,
}

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) enum Bullet {
    Number,
    None,
    Disc,
    Ring,
    Square,
    Dash,
    Diamond,
}

fn valid_casing(value: &str) -> bool {
    matches!(value, "normal" | "small-caps" | "uppercase" | "lowercase")
}

pub(super) fn valid_color(value: &str) -> bool {
    matches!(value.len(), 7 | 9)
        && value.starts_with('#')
        && value[1..].bytes().all(|c| c.is_ascii_hexdigit())
}

// Half-open UTF-16 offsets correspond to the browser selection. Omitted
// attributes inherit the box typography even after the base face changes.
#[derive(Default, Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct TextRun {
    pub(super) start: usize,
    pub(super) end: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    font: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    casing: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    fill: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    stroke: Option<String>,
    #[serde(rename = "strokeWidth", skip_serializing_if = "Option::is_none")]
    pub(super) stroke_width: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) size: Option<f64>,
    #[serde(rename = "letterSpacing", skip_serializing_if = "Option::is_none")]
    pub(super) letter_spacing: Option<f64>,
    #[serde(rename = "fontWeight", skip_serializing_if = "Option::is_none")]
    font_weight: Option<f64>,
    #[serde(rename = "fontWidth", skip_serializing_if = "Option::is_none")]
    font_width: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    bold: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    italic: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    underline: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    strikethrough: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    kerning: Option<bool>,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "kebab-case")]
enum Blend {
    Normal,
    Multiply,
    Screen,
    Overlay,
    Darken,
    Lighten,
    ColorDodge,
    ColorBurn,
    HardLight,
    SoftLight,
    Difference,
    Exclusion,
    Hue,
    Saturation,
    Color,
    Luminosity,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "kebab-case")]
enum Effect {
    None,
    Glass,
    Repeat,
    Blur,
    Shadow,
    Glow,
}

impl Object {
    pub(super) fn set_style(&mut self, style: Style) -> Result<(), &'static str> {
        if (style.start_cap.is_some()
            || style.end_cap.is_some()
            || style.start_cap_size.is_some()
            || style.end_cap_size.is_some())
            && !matches!(self.content, Content::Path { closed: false, .. })
        {
            return Err("invalid_caps");
        }
        if style.background.as_ref().is_some_and(|color| {
            !matches!(self.content, Content::Text { .. }) || !valid_color(color)
        }) || !valid_color(&style.fill)
            || !valid_color(&style.stroke)
            || style.effect_color.as_ref().is_some_and(|c| !valid_color(c))
            || [style.shadow_x, style.shadow_y, style.shadow_scale_x, style.shadow_scale_y]
                .into_iter()
                .flatten()
                .any(|v| !v.is_finite())
            || [style.shadow_skew_x, style.shadow_skew_y]
                .into_iter()
                .flatten()
                .any(|v| !(v.abs() < 90.))
            || style.repeat_count.is_some_and(|n| !(1.0..=128.0).contains(&n))
            || [style.repeat_x, style.repeat_y].into_iter().flatten()
                .any(|v| !(-1000.0..=1000.0).contains(&v))
            || style.radius.is_some_and(|r| !(0.0..=10000.0).contains(&r))
            || [style.brightness, style.contrast]
                .into_iter()
                .flatten()
                .any(|v| !(-100.0..=100.0).contains(&v))
            || [style.depth, style.blur, style.oval, style.grayscale, style.shadow_origin_x, style.shadow_origin_y]
                .into_iter()
                .flatten()
                .any(|v| !(0.0..=100.0).contains(&v))
            || style.miter_limit.is_some_and(|v| !v.is_finite() || v < 1.)
            || !(0.0..=100.0).contains(&style.stroke_width)
        {
            return Err("invalid_paint");
        }
        match (&self.content, &style.typography) {
            (Content::Text { .. }, Some(t))
                if t.runs.iter().all(|r| {
                    r.start < r.end
                        && r.font.as_ref().is_none_or(|f| {
                            !f.trim().is_empty() && f.len() <= 1024 && !f.chars().any(char::is_control)
                        })
                        && r.casing.as_deref().is_none_or(valid_casing)
                        && r.fill.as_deref().is_none_or(valid_color)
                        && r.stroke.as_deref().is_none_or(valid_color)
                        && r.stroke_width.is_none_or(|n| (0.0..=100.0).contains(&n))
                        && r.font_weight.is_none_or(|n| (1.0..=1000.).contains(&n))
                        && r.font_width.is_none_or(|n| (50.0..=200.).contains(&n))
                        && r.letter_spacing.is_none_or(f64::is_finite)
                        && r.size.is_none_or(|n| (1.0..=1024.0).contains(&n))
                })
                    && t.runs.windows(2).all(|w| w[0].end <= w[1].start)
                    && !t.font.trim().is_empty()
                    && t.font.len() <= 1024
                    && !t.font.chars().any(char::is_control)
                    && matches!(
                        t.face.as_str(),
                        "regular" | "bold" | "italic" | "boldItalic"
                    )
                    && (1.0..=1024.0).contains(&t.size)
                    && t.bullet_gap.is_none_or(|gap| (0.0..=1024.).contains(&gap))
                    && matches!(t.bullet_align.as_deref(), None | Some("auto" | "start" | "end"))
                    && t.bullet_font.as_ref().is_none_or(|font| {
                        font.len() <= 1024 && !font.chars().any(char::is_control)
                    })
                    && t.font_weight.is_none_or(|n| (1.0..=1000.).contains(&n))
                    && t.font_width.is_none_or(|n| (50.0..=200.).contains(&n))
                    && t.letter_spacing.is_none_or(|v| v.is_finite())
                    && (50.0..=500.0).contains(&t.line_height)
                    && matches!(t.align.as_str(), "left" | "center" | "right")
                    && matches!(t.vertical.as_str(), "top" | "middle" | "bottom")
                    && valid_casing(&t.casing) => {}
            (
                Content::Circle { .. }
                | Content::Math { .. }
                | Content::Html { .. }
                | Content::Svg { .. }
                | Content::Image { .. }
                | Content::Rectangle
                | Content::Frame { .. }
                | Content::Path { .. },
                None,
            ) => {}
            _ => return Err("invalid_typography"),
        }
        self.style = Some(style);
        Ok(())
    }
}

impl From<&Content> for Style {
    fn from(content: &Content) -> Self {
        let text = matches!(content, Content::Text { .. });
        let path = matches!(content, Content::Path { .. });
        Self {
            blend: None,
            effect: None,
            repeat_count: None,
            repeat_x: None,
            repeat_y: None,
            radius: None,
            oval: None,
            grayscale: None,
            brightness: None,
            contrast: None,
            blur: None,
            effect_color: None,
            shadow_x: None,
            shadow_y: None,
            shadow_scale_x: None,
            shadow_scale_y: None,
            shadow_skew_x: None,
            shadow_skew_y: None,
            shadow_origin_x: None,
            shadow_origin_y: None,
            shadow_rotate: None,
            depth: None,
            gradient: None,
            background: None,
            start_cap: None,
            end_cap: None,
            start_cap_size: None,
            end_cap_size: None,
            fill: if matches!(content, Content::Frame { .. }) {
                "#FFFFFF"
            } else if matches!(
                content,
                Content::Html { .. } | Content::Svg { .. } | Content::Image { .. }
            ) {
                "#00000000"
            } else if text || matches!(content, Content::Math { .. }) {
                "#0D1821"
            } else if path {
                "#A0EEC0"
            } else {
                "#3E7CB1"
            }
            .into(),
            stroke: "#0D1821".into(),
            stroke_join: None,
            miter_limit: None,
            stroke_width: if path { 5. } else { 0. },
            typography: text.then(|| Typography {
                runs: Vec::new(),
                bullet: None,
                bullet_gap: None,
                bullet_align: None,
                bullet_font: None,
                mirror: None,
                transpose: false,
                underline: false,
                strikethrough: false,
                kerning: None,
                font: "Arial".into(),
                face: "regular".into(),
                size: 48.,
                line_height: 125.,
                letter_spacing: None,
                font_weight: None,
                font_width: None,
                align: "left".into(),
                vertical: "middle".into(),
                casing: "normal".into(),
            }),
        }
    }
}

impl Object {
    pub(super) fn measure(
        &self,
        known: taffy::Size<Option<f32>>,
        space: taffy::Size<taffy::AvailableSpace>,
    ) -> taffy::Size<f32> {
        use taffy::{AvailableSpace, Size};
        let Some(s) = &self.sizing else {
            return Size::ZERO;
        };
        let mut width = s.basis_width as f32;
        let mut height = s.basis_height as f32;
        if let Content::Text { text, .. } = &self.content {
            let (size, line, gutter) = self
                .style
                .as_ref()
                .and_then(|s| s.typography.as_ref())
                .map_or((48., 60., 0.), |t| {
                    (
                        t.size as f32,
                        (t.size * t.line_height / 100.) as f32,
                        if matches!(t.bullet, None | Some(Bullet::None)) {
                            0.
                        } else {
                            (t.size + t.bullet_gap.unwrap_or(t.size / 2.)) as f32
                        },
                    )
                });
            // Approximate system font advances without making storage depend on a webview.
            let advances = text.split('\n').map(|line| {
                let body = if gutter > 0. {
                    line.trim_start_matches('\t')
                } else {
                    line
                };
                let indent = gutter * (1 + line.len() - body.len()) as f32;
                indent
                    + body
                        .chars()
                        .map(|ch| if ch.is_ascii() { size * 0.54 } else { size })
                        .sum::<f32>()
            });
            width = advances.clone().fold(1., f32::max);
            let rotated = self
                .style
                .as_ref()
                .and_then(|s| s.typography.as_ref())
                .is_some_and(|t| t.transpose);
            let (extent, available) = if rotated {
                (known.height, space.height)
            } else {
                (known.width, space.width)
            };
            let limit = extent
                .unwrap_or(match available {
                    AvailableSpace::Definite(v) => v,
                    AvailableSpace::MinContent => size,
                    _ => width,
                })
                .max(1.);
            width = width.min(limit);
            height = line * advances.map(|w| (w / limit).ceil().max(1.)).sum::<f32>();
            if rotated {
                std::mem::swap(&mut width, &mut height);
            }
        }
        Size {
            width: known.width.unwrap_or(width),
            height: known.height.unwrap_or(height),
        }
    }
}
#[cfg(test)]
mod tests {
    use crate::document::{Command, Document, History};
    use serde_json::{json, to_value};

    #[test]
    fn style_history_preserves_text_and_frame_and_rejects_bad_edits() {
        let mut history = History::new(Document::new(800.));
        let add = json!({"type":"addObject","id":"a","origin":{"x":10,"y":20},
            "width":240,"height":50,"content":{"kind":"text","text":"Hello"}});
        let style = json!({"background":"#A0EEC080","fill":"#0D1821","stroke":"#00000000","strokeWidth":2.0,"strokeJoin":"miter","miterLimit":4.0,
            "typography":{"font":"Times New Roman","face":"boldItalic","size":80.0,"lineHeight":110.0,
            "align":"center","vertical":"bottom","casing":"uppercase",
            "runs":[{"start":0,"end":2,"stroke":"#B9314F","strokeWidth":0.0}]}});
        let change = json!({"type":"setStyle","styles":{"a":style}});
        for value in [add, change.clone()] {
            let edit = serde_json::from_value(value).unwrap();
            Command::Edit { edit }.apply(&mut history).unwrap();
        }
        let styled = to_value(&history.current().scene.objects["a"]).unwrap();
        assert_eq!(styled["style"], style);
        assert_eq!(styled["content"]["text"], "Hello");
        assert_eq!(styled["height"], 50.0);
        for (path, value) in [
            ("/background", json!("#1234567Z")),
            ("/fill", json!("#zzzzzz")),
            ("/strokeWidth", json!(-1)),
            ("/miterLimit", json!(0.5)),
            ("/typography/runs/0/stroke", json!("oops")),
            ("/typography/runs/0/strokeWidth", json!(101)),
            ("/typography/size", json!(0)),
            ("/typography/align", json!("bad")),
            ("/typography", json!(null)),
        ] {
            let mut invalid = change.clone();
            *invalid["styles"]["a"].pointer_mut(path).unwrap() = value;
            let edit = serde_json::from_value(invalid).unwrap();
            assert!(Command::Edit { edit }.apply(&mut history).is_err());
        }
        history.undo();
        assert!(history.current().scene.objects["a"].style.is_none());
        history.redo();
        assert_eq!(
            to_value(&history.current().scene.objects["a"]).unwrap(),
            styled
        );
    }
}
