use super::super::{Object, animation::Animation};
use serde_json::Value;
use std::collections::HashMap;

type Replacements = HashMap<String, String>;

// Preserve sparse patches, including explicit resets and inherited faces.
fn replace_field(text: &mut Value, field: &str, replacements: &Replacements) {
    if let Some(Value::String(name)) = text.get_mut(field)
        && let Some(next) = replacements.get(name)
    {
        name.clone_from(next);
    }
}

pub(in crate::document::scene) fn replace_fonts<'a>(
    objects: impl Iterator<Item = &'a mut Object>,
    animation: Option<&mut Animation>,
    replacements: &Replacements,
) {
    for text in objects.filter_map(|object| object.style.as_mut()?.typography.as_mut()) {
        for name in std::iter::once(&mut text.font)
            .chain(&mut text.bullet_font)
            .chain(text.runs.iter_mut().filter_map(|run| run.font.as_mut()))
        {
            if let Some(next) = replacements.get(name) {
                name.clone_from(next);
            }
        }
    }

    let Some(animation) = animation else { return };
    for patch in animation
        .transitions
        .values_mut()
        .flat_map(|t| t.changes.values_mut())
    {
        let Some(text) = patch.pointer_mut("/style/typography") else {
            continue;
        };
        replace_field(text, "font", replacements);
        replace_field(text, "bulletFont", replacements);
        match text.get_mut("runs") {
            Some(Value::Array(runs)) => {
                for run in runs {
                    replace_field(run, "font", replacements);
                }
            }
            Some(Value::Object(runs)) => {
                for run in runs.values_mut() {
                    replace_field(run, "font", replacements);
                }
            }
            _ => {}
        }
    }
}
