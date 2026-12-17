import { incoming, nextKnot, lineTip, type Knot } from "./path";
import type { Point } from "./scene";

// Project onto the finite edges of a closed outline in unrotated coordinates.
export function nearestBorder(points: Point[], start: Point) {
  let point = start, distance = Infinity;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    if (!lengthSquared) continue;
    const t = Math.min(1, Math.max(0, ((start.x - a.x) * dx + (start.y - a.y) * dy) / lengthSquared));
    const x = a.x + dx * t, y = a.y + dy * t;
    const gap = Math.hypot(x - start.x, y - start.y);
    if (gap < distance) {
      point = { x, y };
      distance = gap;
    }
  }
  return { point, distance };
}

// Locate the grabbed point once, in world space. The two end anchors stay fixed.
export function nearestSegment(nodes: Knot[], closed: boolean, start: Point) {
  let best = Infinity, first = 0, t = 0.5, point = start;
  const segments = closed ? nodes.length : nodes.length - 1;
  for (let i = 0; i < segments; i++) {
    const a = nodes[i], b = nodes[nextKnot(nodes, i, closed)];
    if (!b) continue;
    const out = b.straight ? undefined : a.handle;
    const into = b.straight ? undefined : incoming(b);
    const distance = (v: number, record = false) => {
      const u = 1 - v, end = v * v * (3 - 2 * v);
      const offset = (axis: keyof Point) => a[axis] + (b[axis] - a[axis]) * end
        + 3 * u * v * (u * (out?.[axis] ?? 0) + v * (into?.[axis] ?? 0)) - start[axis];
      const dx = offset("x"), dy = offset("y");
      if (record) point = { x: start.x + dx, y: start.y + dy };
      return dx ** 2 + dy ** 2;
    };
    let sample = 0, nearest = Infinity;
    for (let k = 0; k <= 24; k++) {
      const d = distance(k / 24);
      if (d < nearest) { nearest = d; sample = k; }
    }
    let lo = Math.max(0, (sample - 1) / 24), hi = Math.min(1, (sample + 1) / 24);
    for (let k = 0; k < 16; k++) {
      const left = (2 * lo + hi) / 3, right = (lo + 2 * hi) / 3;
      if (distance(left) < distance(right)) hi = right;
      else lo = left;
    }
    const v = nearest === 0 ? sample / 24 : (lo + hi) / 2, gap = distance(v);
    if (gap < best) { first = i; t = v; best = gap; distance(v, true); }
  }
  return { first, t, point, distance: Math.sqrt(best) };
}

export function beginBend(nodes: Knot[], closed: boolean, start: Point) {
  const { first, t } = nearestSegment(nodes, closed, start);
  const second = nextKnot(nodes, first, true);
  const a = nodes[first], b = nodes[second];
  const out = b.straight ? undefined : a.handle;
  const into = b.straight ? undefined : incoming(b);
  // Cubic basis weights give the smallest control displacement that follows
  // the pointer. Limit leverage near an endpoint so it cannot explode.
  const u = 1 - t, p = 3 * u * u * t, q = 3 * u * t * t;
  const denominator = Math.max(0.04, p * p + q * q);
  return (end: Point, constrain: boolean) => {
    const tip = lineTip(start, end, constrain);
    const shift = (offset: Point | undefined, weight: number) => ({
      x: (offset?.x ?? 0) + (tip.x - start.x) * weight / denominator,
      y: (offset?.y ?? 0) + (tip.y - start.y) * weight / denominator,
    });
    const next = nodes.slice();
    next[first] = { ...a, incoming: incoming(a) ?? { x: 0, y: 0 }, handle: shift(out, p) };
    next[second] = { ...b, straight: undefined, incoming: shift(into, q) };
    return next;
  };
}

// De Casteljau subdivision. Preserve the preceding segment even when its
// incoming tangent was implicitly mirrored from this segment's handle.
export function splitSegment(nodes: Knot[], closed: boolean, point: Point) {
  const { first, t } = nearestSegment(nodes, closed, point);
  if (t < 0.001 || t > 0.999) return;
  return splitAt(nodes, first, t);
}

export function splitAt(nodes: Knot[], first: number, t: number) {
  const second = nextKnot(nodes, first, true);
  const a = nodes[first], b = nodes[second];
  const mix = (a: Point, b: Point) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const diff = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y });
  const out = b.straight ? undefined : a.handle;
  const into = b.straight ? undefined : incoming(b);
  const c = { x: a.x + (out?.x ?? 0), y: a.y + (out?.y ?? 0) };
  const d = { x: b.x + (into?.x ?? 0), y: b.y + (into?.y ?? 0) };
  const ac = mix(a,c), cd = mix(c,d), db = mix(d,b);
  const left = mix(ac,cd), right = mix(cd,db), anchor = mix(left,right);
  const next = nodes.slice();
  if (out || into) {
    next[first] = { ...a, incoming: incoming(a) ?? { x: 0, y: 0 }, handle: diff(ac,a) };
    next[second] = { ...b, incoming: diff(db,b) };
    next.splice(first + 1, 0, { ...anchor, incoming: diff(left,anchor), handle: diff(right,anchor) });
  } else next.splice(first + 1, 0, { ...anchor, straight: b.straight });
  return { nodes: next, first, t };
}

export function pullAnchor(split: NonNullable<ReturnType<typeof splitSegment>>, end: Point, constrain: boolean) {
  const nodes = split.nodes.slice();
  const index = split.first + 1;
  const anchor = nodes[index];
  const tip = lineTip(anchor, end, constrain);
  nodes[index] = { x: anchor.x, y: anchor.y, handle: { x: tip.x - anchor.x, y: tip.y - anchor.y } };
  const after = (index + 1) % nodes.length;
  if (nodes[after].straight) nodes[after] = { ...nodes[after], straight: undefined };
  return nodes;
}

export function beginStroke(nodes: Knot[], closed: boolean, start: Point, pull: boolean) {
  const insert = pull ? splitSegment(nodes, closed, start) : undefined;
  const move = insert
    ? (end: Point, shift: boolean) => pullAnchor(insert, end, shift)
    : beginBend(nodes, closed, start);
  return { start, insert, move };
}
