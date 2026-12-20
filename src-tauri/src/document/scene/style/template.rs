use super::Style;
use unicode_segmentation::UnicodeSegmentation;

// Templates follow visible character positions. The editor stores UTF-16 offsets.
fn boundaries(text: &str) -> Vec<usize> {
    std::iter::once(0)
        .chain(text.graphemes(true).scan(0, |offset, cluster| {
            *offset += cluster.encode_utf16().count();
            Some(*offset)
        }))
        .collect()
}

impl Style {
    pub(in crate::document::scene) fn fit_text(&mut self, source: &str, target: &str) {
        let Some(t) = &mut self.typography else {
            return;
        };
        if t.runs.is_empty() || source == target {
            return;
        }
        if let [run] = t.runs.as_mut_slice()
            && run.start == 0
            && run.end == source.encode_utf16().count()
        {
            if !target.is_empty() {
                run.end = target.encode_utf16().count();
                return;
            }
            // An empty default box has no range to carry the typing style.
            let bold = run
                .bold
                .unwrap_or(matches!(t.face.as_str(), "bold" | "boldItalic"));
            let italic = run
                .italic
                .unwrap_or(matches!(t.face.as_str(), "italic" | "boldItalic"));
            t.face = match (bold, italic) {
                (true, true) => "boldItalic",
                (true, false) => "bold",
                (false, true) => "italic",
                _ => "regular",
            }
            .into();
            t.underline = run.underline.unwrap_or(t.underline);
            t.strikethrough = run.strikethrough.unwrap_or(t.strikethrough);
            t.kerning = run.kerning.or(t.kerning);
            t.font_weight = run.font_weight.or_else(|| {
                if run.bold.is_some() && t.font_weight.is_some() {
                    Some(if bold { 700. } else { 400. })
                } else {
                    t.font_weight
                }
            });
            t.font_width = run.font_width.or(t.font_width);
            t.letter_spacing = run.letter_spacing.or(t.letter_spacing);
            t.size = run.size.unwrap_or(t.size);
            if let Some(font) = run.font.take() {
                t.font = font
            }
            if let Some(casing) = run.casing.take() {
                t.casing = casing
            }
            if let Some(fill) = run.fill.take() {
                self.fill = fill
            }
            if let Some(stroke) = run.stroke.take() {
                self.stroke = stroke
            }
            self.stroke_width = run.stroke_width.unwrap_or(self.stroke_width);
        }
        if target.is_empty() {
            t.runs.clear();
            return;
        }
        let from = boundaries(source);
        let to = boundaries(target);
        let offset = |pos| {
            to[from
                .partition_point(|&x| x < pos)
                .min(from.len() - 1)
                .min(to.len() - 1)]
        };
        t.runs.retain_mut(|r| {
            r.start = offset(r.start);
            r.end = offset(r.end);
            r.start < r.end
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn whole_text_style_covers_longer_labels_and_becomes_the_empty_box_typing_style() {
        let mut style: Style = serde_json::from_value(json!({
            "fill":"#0D1821","stroke":"#0D1821","strokeWidth":0,
            "typography":{"font":"Arial","face":"italic","size":40,"lineHeight":110,
                "align":"left","vertical":"middle","underline":false,"strikethrough":false,"casing":"normal","runs":[
                    {"start":0,"end":2,"bold":true,"fill":"#B9314F"}]}
        }))
        .unwrap();
        style.fit_text("🦦", "Title");
        assert_eq!(json!(style)["typography"]["runs"][0]["end"], 5);
        style.fit_text("Title", "");
        assert_eq!(style.fill, "#B9314F");
        let t = style.typography.unwrap();
        assert_eq!(t.face, "boldItalic");
        assert!(t.runs.is_empty());
    }
}
