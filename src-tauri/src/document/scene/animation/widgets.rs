use super::Connection;
use serde_json::{Value, json};
use std::collections::{BTreeSet, HashMap, VecDeque};

type Values = HashMap<String, Value>;

fn position(v: &Value) -> Option<[f64; 2]> {
    Some([v["x"].as_f64()?, v["y"].as_f64()?])
}

fn anchor(point: &Value, values: &Values) -> Option<[f64; 2]> {
    let object = values.get(point["object"].as_str()?)?;
    let [x, y] = position(object)?;
    let w = object["width"].as_f64()?;
    let h = object["height"].as_f64()?;
    let (sin, cos) = object["rotation"]
        .as_f64()
        .unwrap_or_default()
        .to_radians()
        .sin_cos();
    let [u, v] = [point["u"].as_f64()?, point["v"].as_f64()?];
    let dx = (u - 0.5) * w;
    let dy = (v - 0.5) * h;
    Some([
        x + w / 2. + dx * cos - dy * sin,
        y + h / 2. + dx * sin + dy * cos,
    ])
}

fn endpoints<'a>(
    measure: &'a Value,
    values: &Values,
) -> Option<(&'a str, &'a str, [f64; 2], [f64; 2])> {
    let a = measure["a"].as_str()?;
    let b = measure["b"].as_str()?;
    Some((a, b, position(values.get(a)?)?, position(values.get(b)?)?))
}

// Fit a uniform scale, rotation and translation to local handle addresses.
// The path's control polygon is never part of the optimization.
fn fit(item: &mut Value, points: &[[f64; 4]]) -> f64 {
    let mut center = [0.; 4];
    for point in points {
        for (mean, x) in center.iter_mut().zip(point) {
            *mean += x / points.len() as f64;
        }
    }
    let [u, v, x, y] = center;
    let w = item["width"].as_f64().unwrap();
    let h = item["height"].as_f64().unwrap();
    let (mut dot, mut cross, mut span) = (0., 0., 0.);
    for &[px, py, qx, qy] in points {
        let (a, b) = ((px - u) * w, (py - v) * h);
        dot += a * (qx - x) + b * (qy - y);
        cross += a * (qy - y) - b * (qx - x);
        span += a * a + b * b;
    }
    let length = dot.hypot(cross);
    let (scale, angle) = if span > 1e-10 && length > 1e-10 {
        (length / span, cross.atan2(dot))
    } else {
        (
            1.,
            item["rotation"].as_f64().unwrap_or_default().to_radians(),
        )
    };
    let (sin, cos) = angle.sin_cos();
    let (w, h) = (w * scale, h * scale);
    let (dx, dy) = ((u - 0.5) * w, (v - 0.5) * h);
    let mut error = 0f64;
    for (key, value) in [
        ("x", x - w / 2. - dx * cos + dy * sin),
        ("y", y - h / 2. - dx * sin - dy * cos),
        ("rotation", angle.to_degrees()),
        ("width", w),
        ("height", h),
    ] {
        let delta = (value - item[key].as_f64().unwrap_or_default()).abs();
        if delta > 1e-8 {
            item[key] = json!(value);
            error = error.max(delta);
        }
    }
    error
}

// Project in UUID order so a seek and a replay have the same starting pose.
pub(super) fn solve(
    ids: &BTreeSet<String>,
    values: &mut Values,
    links: &[&Connection],
    step: Option<&super::Transition>,
) -> Result<(), &'static str> {
    if ids.is_empty() {
        return Connection::solve(links, values);
    }
    let driven = |id: &str, key: &str| {
        links
            .iter()
            .any(|l| l.target == id && l.target_property() == key)
    };
    // A pinned endpoint fixes the far end of a rigid span. Project away
    // from pins before honoring drag direction, including zero-length joins.
    let mut edges: HashMap<&str, Vec<&str>> = HashMap::new();
    let mut depth = HashMap::new();
    let mut queue = VecDeque::new();
    for id in ids {
        let v = &values[id];
        let locked = |key: &str| v["locks"][key] == true || driven(id, key);
        if locked("x") && locked("y") {
            depth.insert(id.clone(), 0usize);
            queue.push_back(id.clone());
        }
        if locked("distance")
            && (locked("angle") || v["distance"].as_f64() == Some(0.))
            && let Some((a, b, _, _)) = endpoints(v, values)
        {
            edges.entry(a).or_default().push(b);
            edges.entry(b).or_default().push(a);
        }
    }
    while let Some(id) = queue.pop_front() {
        for &next in edges.get(id.as_str()).into_iter().flatten() {
            if !depth.contains_key(next) {
                depth.insert(next.to_owned(), depth[&id] + 1);
                queue.push_back(next.to_owned());
            }
        }
    }
    let rank = |id: &str| depth.get(id).copied().unwrap_or(usize::MAX);
    for _ in 0..12 {
        for id in ids {
            let Some(p) = anchor(&values[id], values) else {
                continue;
            };
            let v = values.get_mut(id).unwrap();
            for (axis, x) in ["x", "y"].into_iter().zip(p) {
                if v["locks"][axis] != true && !driven(id, axis) {
                    v[axis] = json!(x);
                }
            }
        }
        for id in ids {
            let Some((_, _, [ax, ay], [bx, by])) = endpoints(&values[id], values) else {
                continue;
            };
            let v = values.get_mut(id).unwrap();
            if v["locks"]["distance"] != true {
                v["distance"] = json!((bx - ax).hypot(by - ay));
            }
            if v["locks"]["angle"] != true {
                v["angle"] = json!((by - ay).atan2(bx - ax).to_degrees());
            }
        }
        Connection::solve(links, values)?;
        let mut error: f64 = 0.;
        for id in ids {
            let v = &values[id];
            let Some((a, b, [ax, ay], [bx, by])) = endpoints(v, values) else {
                continue;
            };
            let Some(r) = v["distance"].as_f64() else {
                continue;
            };
            let (sin, cos) = v["angle"]
                .as_f64()
                .unwrap_or_default()
                .to_radians()
                .sin_cos();
            let moved = |id: &str| {
                step.and_then(|t| t.changes.get(values[id]["object"].as_str().unwrap_or(id)))
                    .is_some_and(|p| p.get("x").is_some() || p.get("y").is_some())
            };
            let reverse = rank(b) < rank(a) || (rank(a) == rank(b) && moved(b) && !moved(a));
            let (a, b) = (a.to_owned(), b.to_owned());
            for (key, delta) in [("x", ax + r * cos - bx), ("y", ay + r * sin - by)] {
                if delta.abs() < 1e-8 {
                    continue;
                }
                let free_a = values[&a]["locks"][key] != true && !driven(&a, key);
                let free_b = values[&b]["locks"][key] != true && !driven(&b, key);
                let (target, d) = if free_a && (!free_b || reverse) {
                    (&a, -delta)
                } else if free_b {
                    (&b, delta)
                } else {
                    continue;
                };
                let point = values.get_mut(target).unwrap();
                point[key] = json!(point[key].as_f64().unwrap() + d);
                error = error.max(d.abs());
            }
        }
        let mut groups: HashMap<String, Vec<[f64; 4]>> = HashMap::new();
        for id in ids {
            let v = &values[id];
            let (Some(obj), Some([x, y]), Some(u), Some(v)) = (
                v["object"].as_str(),
                position(v),
                v["u"].as_f64(),
                v["v"].as_f64(),
            ) else {
                continue;
            };
            groups.entry(obj.to_owned()).or_default().push([u, v, x, y]);
        }
        for (id, points) in groups {
            if let Some(item) = values.get_mut(&id)
                && item["width"].is_number()
                && item["height"].is_number()
            {
                error = error.max(fit(item, &points));
            }
        }
        if error < 1e-8 {
            break;
        }
    }
    Ok(())
}

#[test]
fn handles_transform_the_box_without_mutating_the_curve() {
    let mut path = json!({"x":0,"y":0,"width":100,"height":20,"content":{"nodes":[{"x":0,"y":0.5,"handle":{"x":0.3,"y":0.7}},{"x":1,"y":0.5}]}});
    let original = path["content"].clone();
    fit(&mut path, &[[0., 0.5, 10., 30.]]);
    assert_eq!(position(&path), Some([10., 20.]));
    fit(&mut path, &[[0., 0.5, 10., 30.], [1., 0.5, 10., 230.]]);
    assert_eq!(path["rotation"], json!(90.));
    assert_eq!(path["width"], json!(200.));
    assert_eq!(path["height"], json!(40.));
    assert_eq!(path["content"], original);
}

#[test]
fn pulling_on_a_join_cannot_break_a_pinned_rigid_span() {
    for (rope, join) in [("first", "last"), ("last", "first")] {
        let mut values = Values::from([
            (
                "top".into(),
                json!({"x":1500,"y":310,"locks":{"x":true,"y":true}}),
            ),
            ("tip".into(), json!({"x":1500,"y":480})),
            ("hook".into(), json!({"x":1500,"y":800})),
            (
                rope.into(),
                json!({"a":"top","b":"tip","distance":170,"angle":90,"locks":{"distance":true,"angle":true}}),
            ),
            (
                join.into(),
                json!({"a":"tip","b":"hook","distance":0,"locks":{"distance":true}}),
            ),
        ]);
        let mut step = super::Transition::default();
        step.changes.insert("hook".into(), json!({"y":800}));
        solve(
            &values.keys().cloned().collect(),
            &mut values,
            &[],
            Some(&step),
        )
        .unwrap();
        assert_eq!(position(&values["hook"]), Some([1500., 480.]));
        assert_eq!(position(&values["tip"]), position(&values["hook"]));
    }
}
