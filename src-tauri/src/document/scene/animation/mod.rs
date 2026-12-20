use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub(crate) struct Animation {
    #[serde(default)]
    pub handles: Vec<Handle>,
    #[serde(default, rename = "slideLinks")]
    pub slide_links: HashMap<String, SlideLink>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub ends: Vec<String>,
    #[serde(default, rename = "endDelays", skip_serializing_if = "HashMap::is_empty")]
    pub end_delays: HashMap<String, f64>,
    pub sequences: HashMap<String, Vec<Keyframe>>,
    pub introduced: HashMap<String, String>,
    pub transitions: HashMap<String, Transition>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct Keyframe {
    pub id: String,
    pub name: String,
    pub automatic: bool,
    pub delay: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum SlideEffectKind {
    Morph,
    Fade,
    Push,
    Cover,
    Pull,
    Wipe,
    Split,
    Blinds,
    Checker,
    Comb,
    #[serde(rename = "randomBar")]
    RandomBar,
    Dissolve,
    Random,
    Cut,
    Wheel,
    Strips,
    Diamond,
    Plus,
    Circle,
    Zoom,
    Wedge,
    Flash,
    Newsflash,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub(crate) struct SlideEffect {
    pub kind: SlideEffectKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub variant: Option<SlideEffectKind>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dir: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub orient: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub spokes: Option<u32>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub(crate) struct SlideLink {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub effect: Option<SlideEffect>,
    pub from: String,
    pub to: String,
    #[serde(default, rename = "throughBlack", skip_serializing_if = "std::ops::Not::not")]
    pub through_black: bool,
    #[serde(default, rename = "stagedFade", skip_serializing_if = "std::ops::Not::not")]
    pub staged_fade: bool,
    #[serde(default)]
    pub automatic: bool,
    #[serde(default)]
    pub delay: f64,
}

mod author;
mod contour;
mod copies;
mod design;
mod text_edit;
mod evaluate;
mod group_motion;
mod hue;
mod interpolate;
pub(super) use interpolate::{changes, merge};
mod line;
mod links;
mod migrate;
mod style_keys;
mod motion;
mod properties;
mod run_metrics;
mod timing;
mod validation;
mod view;
mod widgets;
use serde_json::Value;
pub(crate) use view::View;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct Transition {
    pub duration: f64,
    // Previously authored intervals can still supply a fallback.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub ease: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub curve: Option<[f64; 4]>,
    pub changes: HashMap<String, Value>,
    pub morphs: Vec<Morph>,
    pub connect: Vec<Connection>,
    pub disconnect: Vec<String>,
}

// Absent transitions are instantaneous, including hand-written Org keyframes.
impl Default for Transition {
    fn default() -> Self {
        Self {
            curve: None,
            duration: 0.6,
            ease: String::new(),
            changes: HashMap::new(),
            morphs: vec![],
            connect: vec![],
            disconnect: vec![],
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct Morph {
    pub from: String,
    pub to: String,
    pub mode: String,
    pub unit: String,
    pub matching: String,
    pub anchors: Vec<[usize; 2]>,
    pub copy: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Connection {
    pub id: String,
    pub source: String,
    pub target: String,
    pub property: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub target_property: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub factor: Option<f64>,
    pub offset: f64,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct Handle {
    pub id: String,
    pub owner: String,
    pub object: String,
    pub property: String,
    pub x: f64,
    pub y: f64,
    pub start: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub(super) struct Playback {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reveal: Option<Reveal>,
    pub rotation: f64,
    pub opacity: f64,
    pub show: bool,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub paragraphs: Vec<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stretch: Option<[f64; 2]>,
    #[serde(rename = "frameOffset", skip_serializing_if = "Option::is_none")]
    pub frame_offset: Option<[f64; 2]>,
}

// Derived from the visibility track. Never written as a layout property.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub(super) struct Reveal {
    pub effect: String,
    pub progress: f64,
    pub exiting: bool,
    #[serde(rename = "textSteps", skip_serializing_if = "Option::is_none")]
    pub text_steps: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rows: Option<[Vec<f64>; 2]>,
}

impl Default for Playback {
    fn default() -> Self {
        Self {
            reveal: None,
            rotation: 0.,
            opacity: 1.,
            show: true,
            paragraphs: vec![],
            stretch: None,
            frame_offset: None,
        }
    }
}

#[cfg(test)]
mod tests;
