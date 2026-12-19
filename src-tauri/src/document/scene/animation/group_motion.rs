use super::super::{
    Point,
    pivot::{RotationBox, rotation_pivot},
};
use super::{Transition, interpolate::mix_angle};
use serde_json::Value;
use std::collections::{BTreeMap, HashMap};

impl RotationBox {
    fn read(v: &Value) -> Option<Self> {
        Some(Self {
            circle: v["content"]["kind"] == "circle",
            origin: Point {
                x: v["x"].as_f64()?,
                y: v["y"].as_f64()?,
            },
            width: v["width"].as_f64()?,
            height: v["height"].as_f64()?,
            rotation: v["rotation"].as_f64()?,
        })
    }
}

fn rotate(p: Point, pivot: Point, turn: f64, sx: f64, sy: f64, resize_last: bool) -> Point {
    let (sin, cos) = turn.to_radians().sin_cos();
    let (mut x, mut y) = (p.x - pivot.x, p.y - pivot.y);
    if !resize_last {
        x *= sx;
        y *= sy;
    }
    Point {
        x: pivot.x + (if resize_last { sx } else { 1. }) * (x * cos - y * sin),
        y: pivot.y + (if resize_last { sy } else { 1. }) * (x * sin + y * cos),
    }
}

// Existing decks record member poses. Only reconstruct a shared turn when
// every member's final center, angle and size agree with the same transform.
pub(super) fn centers(
    start: &HashMap<String, Value>,
    end: &HashMap<String, Value>,
    step: Option<&Transition>,
    t: f64,
    span: f64,
) -> HashMap<String, Point> {
    let mut result = HashMap::new();
    if t == 0.
        || !step.is_some_and(|step| {
            step.changes
                .values()
                .any(|patch| patch.get("rotation").is_some())
        })
    {
        return result;
    }
    let mut groups = BTreeMap::new();
    for (id, v) in start {
        if let Some(path) = v["groups"].as_array() {
            for (depth, group) in path.iter().enumerate() {
                if let Some(key) = group.as_str() {
                    groups.entry((depth, key)).or_insert_with(Vec::new).push(id);
                }
            }
        }
    }
    // Outer groups take precedence. Independently edited subgroups still qualify.
    for mut ids in groups.into_values() {
        if ids.len() < 2 || result.contains_key(ids[0]) {
            continue;
        }
        ids.sort_unstable();
        let motion = step.and_then(|s| s.changes.get(ids[0])?.get("motion"));
        let Some(members) = ids
            .iter()
            .map(|&id| {
                let patch = step.and_then(|s| s.changes.get(id));
                if patch.is_some_and(|p| p["unlinked"] == true)
                    || patch.and_then(|p| p.get("motion")) != motion
                    || start[id]["parent"] != start[ids[0]]["parent"]
                {
                    return None;
                }
                Some((
                    id,
                    RotationBox::read(&start[id])?,
                    RotationBox::read(&end[id])?,
                ))
            })
            .collect::<Option<Vec<_>>>()
        else {
            continue;
        };
        let (_, a, b) = &members[0];
        let travel = |id: &String, a: f64, b: f64| {
            if step
                .and_then(|s| s.changes.get(id))
                .is_some_and(|p| p["timing"]["spin"] == true || p.get("rotationTiming").is_some())
            {
                b - a
            } else {
                mix_angle(a, b, 1.) - a
            }
        };
        let turn = travel(ids[0], a.rotation, b.rotation);
        if turn.abs() < 1e-8 {
            continue;
        }
        let (sx, sy) = (b.width / a.width, b.height / a.height);
        if !members.iter().all(|(id, from, to)| {
            (from.width * sx - to.width).abs() < 1e-5
                && (from.height * sy - to.height).abs() < 1e-5
                && (travel(id, from.rotation, to.rotation) - turn).abs() < 1e-5
        }) {
            continue;
        }
        // Match the browser player. Try scaling in local axes first, then
        // in slide axes if the authored endpoints require the opposite order.
        let pivot = rotation_pivot(members.iter().map(|(_, p, _)| p));
        let translation = |resize_last| {
            let target = rotate(a.center(), pivot, turn, sx, sy, resize_last);
            let dx = b.center().x - target.x;
            let dy = b.center().y - target.y;
            for (_, from, to) in &members {
                let p = rotate(from.center(), pivot, turn, sx, sy, resize_last);
                if (p.x + dx - to.center().x).hypot(p.y + dy - to.center().y) >= 1e-5 {
                    return None;
                }
            }
            Some((dx, dy, resize_last))
        };
        let Some((dx, dy, resize_last)) =
            translation(false).or_else(|| if sx != sy { translation(true) } else { None })
        else {
            continue;
        };
        for (id, from, _) in members {
            let angle_progress = step
                .filter(|step| {
                    step.changes
                        .get(id)
                        .is_some_and(|v| v.get("rotationTiming").is_some())
                })
                .map(|step| step.track_progress(id, "rotationTiming", t, span));
            let t = step.map_or(t, |step| step.progress(id, t, span));
            let t = motion.map_or(t, |path| super::motion::progress(path, t));
            let mut p = rotate(
                from.center(),
                pivot,
                turn * angle_progress.unwrap_or(t),
                1. + (sx - 1.) * t,
                1. + (sy - 1.) * t,
                resize_last,
            );
            p.x += dx * t;
            p.y += dy * t;
            result.insert(id.clone(), p);
        }
    }
    result
}
