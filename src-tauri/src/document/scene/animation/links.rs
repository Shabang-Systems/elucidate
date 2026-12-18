use super::{Connection, Transition, interpolate::default_tracking};
use serde_json::{Value, json};
use std::collections::HashMap;

const TRACKING: &str = "style.typography.letterSpacing";

impl Connection {
    pub(super) fn target_property(&self) -> &str {
        self.target_property.as_deref().unwrap_or(&self.property)
    }

    pub(super) fn oriented(&self, step: Option<&Transition>) -> Self {
        let mut link = self.clone();
        if let Some(step) = step {
            let edited = |id: &str, path: &str| {
                step.changes.get(id).is_some_and(|v| {
                    if v.get("widget").is_some() {
                        v["locks"][path] == true
                    } else {
                        v.pointer(&format!("/{}", path.replace('.', "/"))).is_some()
                    }
                })
            };
            if self.factor.is_none()
                && !step.connect.contains(self)
                && edited(&self.target, self.target_property())
                && !edited(&self.source, &self.property)
            {
                std::mem::swap(&mut link.source, &mut link.target);
                if let Some(target) = &mut link.target_property {
                    std::mem::swap(&mut link.property, target);
                }
                link.offset = -link.offset;
            }
        }
        link
    }

    // Bindings use dotted fields, including indexed vector anchors and frame insets.
    pub(super) fn solve(
        links: &[&Self],
        values: &mut HashMap<String, Value>,
    ) -> Result<(), &'static str> {
        let mut pending = links.to_vec();
        while !pending.is_empty() {
            let i = pending
                .iter()
                .position(|link| {
                    !pending.iter().any(|other| {
                        other.target == link.source && other.target_property() == link.property
                    })
                })
                .ok_or("cyclic_binding")?;
            let link = pending.remove(i);
            let pointer = |field: &str| format!("/{}", field.replace('.', "/"));
            let Some(source) = values
                .get(&link.source)
                .and_then(|v| {
                    v.pointer(&pointer(&link.property)).cloned().or_else(|| {
                        let typography = &v["style"]["typography"];
                        (link.property == TRACKING && typography.is_object())
                            .then(|| default_tracking(typography))
                    })
                })
            else {
                continue;
            };
            let Some(target) = values.get_mut(&link.target) else {
                continue;
            };
            let slot = if link.target_property() == TRACKING && source.is_number() {
                target.pointer_mut("/style/typography")
                    .and_then(Value::as_object_mut)
                    .map(|style| style.entry("letterSpacing").or_insert(json!(0.)))
            } else {
                target.pointer_mut(&pointer(link.target_property()))
            };
            if let Some(slot) = slot {
                match source {
                    Value::Number(n) if slot.is_number() => {
                        *slot = json!(n.as_f64().unwrap() * link.factor.unwrap_or(1.) + link.offset)
                    }
                    Value::String(_) if slot.is_string() => *slot = source,
                    Value::Bool(_) if slot.is_boolean() => *slot = source,
                    Value::Array(ref fields)
                        if fields.len() == 4
                            && slot.as_array().is_some_and(|other| other.len() == 4) =>
                    {
                        *slot = source
                    }
                    _ => {}
                }
            }
        }
        Ok(())
    }
}

impl Transition {
    pub(super) fn update_links<'a>(&'a self, active: &mut Vec<&'a Connection>) {
        for link in &self.connect {
            active.retain(|old| old.id != link.id);
            active.push(link);
        }
        active.retain(|link| !self.disconnect.contains(&link.id));
    }
}
