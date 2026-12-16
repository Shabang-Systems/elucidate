use super::{Change, Content, Scene};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(try_from = "ArcValues")]
pub(crate) struct CircularArc {
    pub(super) start: f64,
    pub(super) sweep: f64,
    ratio: f64,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ArcValues {
    start: f64,
    sweep: f64,
    ratio: f64,
}

impl TryFrom<ArcValues> for CircularArc {
    type Error = &'static str;
    fn try_from(
        ArcValues {
            start,
            sweep,
            ratio,
        }: ArcValues,
    ) -> Result<Self, Self::Error> {
        if !(0.0..=360.).contains(&start)
            || !(1.0..=360.).contains(&sweep.abs())
            || !(0.0..=99.).contains(&ratio)
        {
            return Err("invalid_arc");
        }
        Ok(Self {
            start,
            sweep,
            ratio,
        })
    }
}

impl Scene {
    pub(super) fn set_arcs(
        &mut self,
        arcs: HashMap<String, CircularArc>,
    ) -> Result<Change, &'static str> {
        for (id, next) in arcs {
            let object = self.objects.get_mut(&id).ok_or("unknown_object")?;
            let Content::Circle { arc } = &mut Arc::make_mut(object).content else {
                return Err("not_circle");
            };
            *arc = Some(next);
        }
        Ok(Change::EditArc)
    }
}
