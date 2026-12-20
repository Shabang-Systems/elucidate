use serde_json::Value;

// Waypoints are displacements from linear travel, in slide units.
pub(super) fn valid(nodes: &Value) -> bool {
    let Some(nodes) = nodes.as_array() else {
        return false;
    };
    let point = |p: &Value| ["x", "y"].iter().all(|k| p[*k].as_f64().is_some());
    nodes.len() >= 2
        && nodes[0]["move"] != true
        && nodes[0]["at"].as_f64() == Some(0.)
        && nodes.last().unwrap()["at"].as_f64() == Some(1.)
        && nodes.iter().all(|n| {
            point(n)
                && point(&n["handle"])
                && point(&n["incoming"])
                && n["at"].is_number()
                && n.get("pace").is_none_or(|v| {
                    v.as_array().is_some_and(|pace| {
                        pace.len() >= 2
                            && pace[0].as_f64() == Some(0.)
                            && pace.last().unwrap().as_f64() == Some(1.)
                            && pace.windows(2).all(|pair| {
                                pair[0]
                                    .as_f64()
                                    .is_some_and(|a| pair[1].as_f64().is_some_and(|b| a <= b))
                            })
                    })
                })
                && n.get("move").is_none_or(Value::is_boolean)
                && n.get("independent").is_none_or(Value::is_boolean)
        })
        && nodes.windows(2).all(|pair| {
            let a = pair[0]["at"].as_f64();
            let b = pair[1]["at"].as_f64();
            if pair[1]["move"] == true {
                a == b && a != Some(0.)
            } else {
                a < b
            }
        })
}

// Invert the distance table of an imported cubic without introducing
// additional editable waypoints. Native curves use their original clock.
pub(super) fn progress(motion: &Value, t: f64) -> f64 {
    let Some(nodes) = motion["nodes"].as_array() else {
        return t;
    };
    let i = nodes.partition_point(|n| n["at"].as_f64().is_some_and(|at| at < t));
    if i == 0 || i >= nodes.len() {
        return t;
    }
    // Match the editor at a repeat boundary after conversion to seconds.
    if nodes.get(i + 1).is_some_and(|n| n["move"] == true) {
        let at = nodes[i]["at"].as_f64().unwrap();
        if at - t < 1e-12 {
            return at;
        }
    }
    let Some(pace) = nodes[i - 1]["pace"].as_array() else {
        return t;
    };
    let start = nodes[i - 1]["at"].as_f64().unwrap();
    let span = nodes[i]["at"].as_f64().unwrap() - start;
    let local = (t - start) / span;
    let j = pace.partition_point(|v| v.as_f64().is_some_and(|at| at < local));
    if j == 0 || j >= pace.len() {
        return t;
    }
    let left = pace[j - 1].as_f64().unwrap();
    let part = (local - left) / (pace[j].as_f64().unwrap() - left);
    start + span * ((j - 1) as f64 + part) / (pace.len() - 1) as f64
}

pub(super) fn apply_offset(target: &mut Value, motion: &Value, progress: f64) {
    for (i, axis) in ["x", "y"].into_iter().enumerate() {
        let Some(delta) = offset(motion, progress, axis) else {
            continue;
        };
        let coordinate = if target["frame"].is_string() {
            if target["frameOffset"].is_null() {
                target["frameOffset"] = serde_json::json!([0., 0.]);
            }
            target["frameOffset"].get_mut(i)
        } else {
            target.get_mut(axis)
        };
        if let Some(value) = coordinate {
            if let Some(x) = value.as_f64() {
                *value = Value::from(x + delta);
            }
        }
    }
}

fn offset(motion: &Value, progress: f64, axis: &str) -> Option<f64> {
    let Some(nodes) = motion["nodes"].as_array() else {
        return Some(2. * progress * (1. - progress) * motion[axis].as_f64()?);
    };
    if progress >= 1. {
        return nodes.last()?[axis].as_f64();
    }
    let i = nodes
        .partition_point(|n| n["at"].as_f64().is_some_and(|at| at <= progress))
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
