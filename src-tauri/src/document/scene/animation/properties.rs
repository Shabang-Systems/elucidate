use super::super::{Content, Object, Slide, style::Style};
use serde_json::{Value, json};

impl Slide {
    pub(in crate::document::scene) fn properties(&self) -> Value {
        json!({
            "opacity": self.opacity,
            "gradient": self.gradient,
            "background": self.background.as_deref().unwrap_or("#FFFFFF"),
        })
    }

    pub(in crate::document::scene) fn apply_properties(
        &mut self,
        value: Value,
    ) -> Result<(), &'static str> {
        self.opacity = value["opacity"].as_f64().unwrap_or(1.).clamp(0., 1.);
        self.gradient =
            serde_json::from_value(value["gradient"].clone()).map_err(|_| "invalid_gradient")?;
        self.background = value["background"].as_str().map(str::to_owned);
        Ok(())
    }
}

impl Object {
    pub(super) fn properties(&self) -> Value {
        let mut value = json!(self);
        if self.playback.reveal.is_some() {
            value.as_object_mut().unwrap().remove("reveal");
        }
        if self.style.is_none() {
            value["style"] = json!(Style::from(&self.content));
        }
        for (key, default) in [("radius", 0.), ("blur", 12.), ("depth", 18.)] {
            if value["style"][key].is_null() {
                value["style"][key] = json!(default);
            }
        }
        let style = &mut value["style"];
        if style["effect"] == "repeat" {
            for (key, default) in [("repeatCount", 8.), ("repeatX", 50.), ("repeatY", 100.)] {
                if style[key].is_null() {
                    style[key] = json!(default);
                }
            }
        } else if style["effect"] == "shadow" {
            let y = style["blur"].as_f64().unwrap_or(12.) / 2.;
            for (key, default) in [
                ("shadowX", 0.), ("shadowY", y),
                ("shadowScaleX", 100.), ("shadowScaleY", 100.),
                ("shadowSkewX", 0.), ("shadowSkewY", 0.),
                ("shadowOriginX", 50.), ("shadowOriginY", 100.),
            ] {
                if style[key].is_null() {
                    style[key] = json!(default);
                }
            }
            if style["shadowRotate"].is_null() {
                style["shadowRotate"] = json!(false);
            }
            if style["effectColor"].is_null() {
                style["effectColor"] = json!("#0D182140");
            }
        } else if style["effect"] == "glow" && style["effectColor"].is_null() {
            style["effectColor"] = style["fill"].clone();
        }
        if let Content::Image { transpose, .. } = self.content {
            for key in ["oval", "grayscale", "brightness", "contrast"] {
                if style[key].is_null() {
                    style[key] = json!(0.);
                }
            }
            value["content"]["transpose"] = json!(transpose);
        }
        if let Content::Circle { arc: None } = self.content {
            value["content"]["arc"] = json!({"start":0.,"sweep":360.,"ratio":0.});
        }
        if matches!(self.content, Content::Text { .. }) && value["style"]["background"].is_null() {
            value["style"]["background"] = json!("#00000000");
        }
        if let Content::Text { .. } = self.content {
            let typography = &mut value["style"]["typography"];
            for key in ["underline", "strikethrough", "kerning"] {
                if typography[key].is_null() {
                    typography[key] = json!(key == "kerning");
                }
            }
            if typography["runs"].is_null() {
                typography["runs"] = json!([]);
            }
            if typography["bulletGap"].is_null() {
                typography["bulletGap"] = json!(typography["size"].as_f64().unwrap_or(48.) / 2.);
            }
            if typography["bulletAlign"].is_null() {
                typography["bulletAlign"] = json!("auto");
            }
            if typography["bulletFont"].is_null() {
                typography["bulletFont"] = json!("");
            }
            if typography["bullet"].is_null() {
                typography["bullet"] = json!("none");
            }
        }
        if matches!(self.content, Content::Path { .. } | Content::Rectangle) {
            let style = &mut value["style"];
            if style["strokeJoin"].is_null() {
                style["strokeJoin"] = if matches!(self.content, Content::Rectangle) {
                    json!("miter")
                } else {
                    json!("round")
                };
            }
            if style["miterLimit"].is_null() {
                style["miterLimit"] = json!(10.);
            }
        }
        if let Content::Path { closed: false, .. } = self.content {
            for key in ["startCap", "endCap"] {
                if value["style"][key].is_null() {
                    value["style"][key] = json!("flat");
                }
            }
        }
        value
    }

    pub(in crate::document::scene) fn resolved(
        &self,
        mut value: Value,
        sampling: bool,
    ) -> Result<Self, &'static str> {
        if sampling {
            for (key, min, max) in [
                ("brightness", -100., 100.), ("contrast", -100., 100.),
                ("oval", 0., 100.), ("grayscale", 0., 100.),
                ("repeatCount", 1., 128.), ("repeatX", -1000., 1000.), ("repeatY", -1000., 1000.),
                ("radius", 0., 10000.), ("blur", 0., 100.), ("depth", 0., 100.),
                ("shadowOriginX", 0., 100.), ("shadowOriginY", 0., 100.),
                ("shadowSkewX", -89.99999, 89.99999), ("shadowSkewY", -89.99999, 89.99999),
            ] {
                if let Some(n) = value["style"][key].as_f64() {
                    value["style"][key] = json!(n.clamp(min, max));
                }
            }
            if let Some(t) = value.pointer_mut("/style/typography") {
                for (key, min, max) in [("fontWidth", 50., 200.), ("fontWeight", 1., 1000.)] {
                    if let Some(n) = t[key].as_f64() {
                        t[key] = json!(n.clamp(min, max));
                    }
                }
            }
            // Spring curves can overshoot. Keep physical domain limits on
            // the rendered sample without clamping the authored motion.
            if let Some(arc) = value.pointer_mut("/content/arc") {
                for (key, max) in [("start", 360.), ("ratio", 99.), ("sweep", 360.)] {
                    if let Some(n) = arc[key].as_f64() {
                        arc[key] = json!(if key == "sweep" {
                            if n < 0. {
                                n.clamp(-max, -1.)
                            } else {
                                n.clamp(1., max)
                            }
                        } else {
                            n.clamp(0., max)
                        });
                    }
                }
            }
        }
        let mut object: Object = serde_json::from_value(value).map_err(|_| "invalid_pose")?;

        if let (Content::Math { artwork: a, .. }, Content::Math { artwork: b, .. }) =
            (&self.content, &object.content)
            && a != b
        {
            return Err("invalid_asset");
        }
        if matches!(&object.content,Content::Image{src,..} if !super::super::storage::valid_asset(src,false))
        {
            return Err("invalid_asset");
        }
        if object.pdf != self.pdf
            || object.pdf_index != self.pdf_index
            || object.pdf_page != self.pdf_page
            || object.groups != self.groups
            || object.parent != self.parent
            || object.frame != self.frame
            || std::mem::discriminant(&object.content) != std::mem::discriminant(&self.content)
        {
            return Err("invalid_pose");
        }
        if let Some(stretch) = &mut object.playback.stretch {
            for factor in stretch {
                if sampling {
                    *factor = factor.max(1e-9);
                } else if *factor <= 0. {
                    return Err("invalid_pose");
                }
            }
        }
        if sampling {
            object.width = object.width.max(0.001);
            object.height = object.height.max(0.001);
            object.playback.opacity = object.playback.opacity.clamp(0., 1.);

            for weight in &mut object.playback.paragraphs {
                *weight = weight.clamp(0., 1.);
            }
        } else {
            if object.width <= 0.
                || object.height <= 0.
                || !(0.0..=1.).contains(&object.playback.opacity)
                || object
                    .playback
                    .paragraphs
                    .iter()
                    .any(|v| !(0.0..=1.).contains(v))
            {
                return Err("invalid_pose");
            }
            if let Some(style) = object.style.take() {
                object.set_style(style)?;
            }
            if let Content::Path {
                tool,
                nodes,
                closed,
            } = &object.content
            {
                tool.validate(nodes, *closed)?;
            }
        }
        Ok(object)
    }
}
