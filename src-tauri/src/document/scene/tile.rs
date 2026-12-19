use serde::{Deserialize, Deserializer, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ImageTile {
    enabled: bool,
    pub(super) x: f64,
    pub(super) y: f64,
    #[serde(deserialize_with = "period")]
    pub(super) width: f64,
    #[serde(deserialize_with = "period")]
    pub(super) height: f64,
    flip_x: bool,
    flip_y: bool,
}

fn period<'de, D: Deserializer<'de>>(input: D) -> Result<f64, D::Error> {
    let value = f64::deserialize(input)?;
    if value > 0. && value.is_finite() {
        Ok(value)
    } else {
        Err(serde::de::Error::custom("invalid_tile_size"))
    }
}
