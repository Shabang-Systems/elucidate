use super::super::{Point, transform::bounds_of};
use super::{Transition, interpolate::mix_angle};
use serde_json::Value;
use std::collections::{BTreeMap, HashMap};

struct Pose {
    origin: Point,
    width: f64,
    height: f64,
    rotation: f64,
}

impl Pose {
    fn read(v: &Value) -> Option<Self> {
        Some(Self {
            origin: Point {
                x: v["x"].as_f64()?,
                y: v["y"].as_f64()?,
            },
            width: v["width"].as_f64()?,
            height: v["height"].as_f64()?,
            rotation: v["rotation"].as_f64()?,
        })
    }

    fn center(&self) -> Point {
        Point {
            x: self.origin.x + self.width / 2.,
            y: self.origin.y + self.height / 2.,
        }
    }
}

fn rotate(p: Point, pivot: Point, turn: f64, scale: f64) -> Point {
    let (sin, cos) = turn.to_radians().sin_cos();
    let (x, y) = (p.x - pivot.x, p.y - pivot.y);
    Point {
        x: pivot.x + scale * (x * cos - y * sin),
        y: pivot.y + scale * (x * sin + y * cos),
    }
}

// Existing decks record member poses. Only reconstruct a shared turn when
// every member's final center, angle and size agree with the same transform.
pub(super) fn centers(
    start: &HashMap<String, Value>,
    end: &HashMap<String, Value>,
    step: Option<&Transition>,
    t: f64,
) -> HashMap<String, Point> {
    let mut result = HashMap::new();
    if t == 0.
        || t == 1.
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
        let Some(members) = ids
            .iter()
            .map(|&id| {
                let patch = step.and_then(|s| s.changes.get(id));
                if patch.is_some_and(|p| p["unlinked"] == true || p.get("motion").is_some())
                    || start[id]["parent"] != start[ids[0]]["parent"]
                {
                    return None;
                }
                Some((id, Pose::read(&start[id])?, Pose::read(&end[id])?))
            })
            .collect::<Option<Vec<_>>>()
        else {
            continue;
        };
        let (_, a, b) = &members[0];
        let turn = mix_angle(a.rotation, b.rotation, 1.) - a.rotation;
        if turn.abs() < 1e-8 {
            continue;
        }
        let scale = b.width / a.width;
        let [l, top, r, bottom] = bounds_of(members.iter().map(|(id, p, _)| {
            let angle = if start[*id]["content"]["kind"] == "circle" {
                0.
            } else {
                p.rotation
            };
            (p.origin, p.width, p.height, angle)
        }));
        let pivot = Point {
            x: (l + r) / 2.,
            y: (top + bottom) / 2.,
        };
        let target = rotate(a.center(), pivot, turn, scale);
        let dx = b.center().x - target.x;
        let dy = b.center().y - target.y;
        if !members.iter().all(|(_, from, to)| {
            let p = rotate(from.center(), pivot, turn, scale);
            (p.x + dx - to.center().x).hypot(p.y + dy - to.center().y) < 1e-5
                && (from.width * scale - to.width).abs() < 1e-5
                && (from.height * scale - to.height).abs() < 1e-5
                && (mix_angle(from.rotation, to.rotation, 1.) - from.rotation - turn).abs() < 1e-5
        }) {
            continue;
        }
        for (id, from, _) in members {
            let mut p = rotate(from.center(), pivot, turn * t, 1. + (scale - 1.) * t);
            p.x += dx * t;
            p.y += dy * t;
            result.insert(id.clone(), p);
        }
    }
    result
}
