use super::Point;

pub(super) struct RotationBox {
    pub origin: Point,
    pub width: f64,
    pub height: f64,
    pub rotation: f64,
    pub circle: bool,
}

impl RotationBox {
    pub fn center(&self) -> Point {
        Point {
            x: self.origin.x + self.width / 2.,
            y: self.origin.y + self.height / 2.,
        }
    }
}

pub(super) fn bounds_of(boxes: impl Iterator<Item = (Point, f64, f64, f64)>) -> [f64; 4] {
    let (mut left, mut top, mut right, mut bottom) = (
        f64::INFINITY,
        f64::INFINITY,
        f64::NEG_INFINITY,
        f64::NEG_INFINITY,
    );
    for (p, width, height, angle) in boxes {
        let (sin, cos) = angle.to_radians().sin_cos();
        let w = cos.abs() * width + sin.abs() * height;
        let h = sin.abs() * width + cos.abs() * height;
        left = left.min(p.x + (width - w) / 2.);
        top = top.min(p.y + (height - h) / 2.);
        right = right.max(p.x + (width + w) / 2.);
        bottom = bottom.max(p.y + (height + h) / 2.);
    }
    [left, top, right, bottom]
}

// Keep the pivot in group space across successive turns. A dial with markers
// centered inside the rim turns about the dial even when a tick protrudes.
pub(super) fn rotation_pivot<'a>(items: impl Iterator<Item = &'a RotationBox> + Clone) -> Point {
    let anchor = items
        .clone()
        .max_by(|a, b| (a.width * a.height).total_cmp(&(b.width * b.height)))
        .unwrap();
    let origin = anchor.center();
    if anchor.circle
        && items.clone().all(|o| {
            let p = o.center();
            (p.x - origin.x).hypot(p.y - origin.y) <= anchor.width / 2. + 1e-8
        })
    {
        return origin;
    }
    let (sin, cos) = anchor.rotation.to_radians().sin_cos();
    let [l, t, r, b] = bounds_of(items.map(|o| {
        let p = o.center();
        let (x, y) = (p.x - origin.x, p.y - origin.y);
        let local = Point {
            x: x * cos + y * sin - o.width / 2.,
            y: y * cos - x * sin - o.height / 2.,
        };
        (
            local,
            o.width,
            o.height,
            if o.circle {
                0.
            } else {
                o.rotation - anchor.rotation
            },
        )
    }));
    let (x, y) = ((l + r) / 2., (t + b) / 2.);
    Point {
        x: origin.x + x * cos - y * sin,
        y: origin.y + x * sin + y * cos,
    }
}
