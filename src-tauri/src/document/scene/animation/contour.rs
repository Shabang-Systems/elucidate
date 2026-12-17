use super::super::{Point, path::Knot};
use serde_json::{Value, json};

fn add(a: Point, b: Point, scale: f64) -> Point {
    Point {
        x: a.x + b.x * scale,
        y: a.y + b.y * scale,
    }
}

// Resolve implicit tangents before changing either neighbor.
fn controls(value: &Value, closed: bool) -> Option<Vec<Knot>> {
    let mut nodes: Vec<Knot> = serde_json::from_value(value.clone()).ok()?;
    let count = nodes.len();
    if count < 2 {
        return None;
    }
    for i in 0..count {
        let out = nodes[i].handle.unwrap_or_default();
        nodes[i]
            .incoming
            .get_or_insert(add(Point::default(), out, -1.));
        nodes[i].handle = Some(out);
        if nodes[i].straight && (i != 0 || closed) {
            nodes[(i + count - 1) % count].handle = Some(Point::default());
            nodes[i].incoming = Some(Point::default());
        }
        nodes[i].straight = false;
    }
    Some(nodes)
}

// Preserve anchor order. Match in object space so translation and resizing
// cannot influence where a newly added anchor comes from.
fn expand(mut nodes: Vec<Knot>, target: &[Knot], closed: bool) -> Option<Value> {
    let count = nodes.len();
    let mut result = Vec::with_capacity(target.len());
    for i in 0..count - usize::from(!closed) {
        let j = (i + 1) % count;
        let first = result.len();
        let last = target.len() - (count - i - 1);
        let b = nodes[j].anchor;
        let end = if j == 0 || (!closed && j == count - 1) {
            last
        } else {
            let distance = |k: &usize| {
                let d = add(target[*k].anchor, b, -1.);
                d.x * d.x + d.y * d.y
            };
            (first + 1..=last).min_by(|x, y| distance(x).total_cmp(&distance(y)))?
        };
        let mut a = nodes[i].clone();
        // Split the remaining cubic at equal parameter intervals.
        for remaining in (2..=end - first).rev() {
            let t = 1. / remaining as f64;
            let lerp = |p, q| add(p, add(q, p, -1.), t);
            let out = a.handle.unwrap_or_default();
            let c = add(a.anchor, out, 1.);
            let d = add(b, nodes[j].incoming?, 1.);
            let ac = lerp(a.anchor, c);
            let cd = lerp(c, d);
            let db = lerp(d, b);
            let left = lerp(ac, cd);
            let right = lerp(cd, db);
            let anchor = lerp(left, right);
            a.handle = Some(add(ac, a.anchor, -1.));
            result.push(a);
            let incoming = Some(add(db, b, -1.));
            nodes[j].incoming = incoming;
            a = Knot {
                anchor,
                straight: false,
                move_to: false,
                handle: Some(add(right, anchor, -1.)),
                incoming: Some(add(left, anchor, -1.)),
            };
            if j == 0 {
                result[0].incoming = incoming;
            }
        }
        result.push(a);
    }
    if !closed {
        result.push(nodes.pop()?);
    }
    Some(json!(result))
}

pub(super) fn mix(start: &Value, end: &Value, closed: bool, t: f64) -> Option<Value> {
    let a = start.as_array()?;
    let b = end.as_array()?;
    if a.len() == b.len() && a.iter().zip(b).all(|(x, y)| x["move"] == y["move"]) {
        return None;
    }
    // Subdivide each perimeter independently. A hole must never borrow
    // anchors from the surrounding outline, even if total counts match.
    let split = |_: &Value, next: &Value| next["move"] != true;
    let mut targets = b.chunk_by(split);
    let mut result = Vec::new();
    for source in a.chunk_by(split) {
        let target = targets.next()?;
        let mut from = json!(source);
        let mut to = json!(target);
        if source.len() != target.len() {
            let left = controls(&from, closed)?;
            let right = controls(&to, closed)?;
            if left.len() < right.len() {
                from = expand(left, &right, closed)?;
                to = json!(right);
            } else {
                to = expand(right, &left, closed)?;
                from = json!(left);
            }
        }
        let Value::Array(mut part) = super::interpolate::mix(&from, &to, t) else {
            return None;
        };
        result.append(&mut part);
    }
    targets.next().is_none().then_some(Value::Array(result))
}
