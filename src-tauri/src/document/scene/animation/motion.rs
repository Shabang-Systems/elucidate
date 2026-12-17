use serde_json::Value;

// Waypoints are displacements from linear travel, in slide units.
pub(super) fn valid(nodes: &Value) -> bool {
    let Some(nodes) = nodes.as_array() else {
        return false;
    };
    let point = |p: &Value| ["x", "y"].iter().all(|k| p[*k].as_f64().is_some());
    nodes.len() >= 2
        && nodes[0]["at"].as_f64() == Some(0.)
        && nodes.last().unwrap()["at"].as_f64() == Some(1.)
        && nodes.iter().all(|n| {
            point(n)
                && point(&n["handle"])
                && point(&n["incoming"])
                && n["at"].is_number()
                && n.get("independent").is_none_or(Value::is_boolean)
        })
        && nodes
            .windows(2)
            .all(|pair| pair[0]["at"].as_f64() < pair[1]["at"].as_f64())
}

pub(super) fn offset(motion: &Value, progress: f64, axis: &str) -> Option<f64> {
    let Some(nodes) = motion["nodes"].as_array() else {
        return Some(2. * progress * (1. - progress) * motion[axis].as_f64()?);
    };
    let i = nodes
        .partition_point(|n| n["at"].as_f64().is_some_and(|at| at < progress))
        .max(1)
        .min(nodes.len().saturating_sub(1));
    let b = nodes.get(i)?;
    let a = nodes.get(i.checked_sub(1)?)?;
    let start = a["at"].as_f64()?;
    let t = (progress - start) / (b["at"].as_f64()? - start);
    let u = 1. - t;
    Some(
        a[axis].as_f64()? * u * u * (1. + 2. * t)
            + b[axis].as_f64()? * t * t * (1. + 2. * u)
            + 3. * u * t * (u * a["handle"][axis].as_f64()? + t * b["incoming"][axis].as_f64()?),
    )
}
