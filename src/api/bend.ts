import { incoming, lineTip, type Knot } from "./path";
import type { Point } from "./scene";

// Locate the grabbed point once, in world space. The two end anchors stay fixed.
export function beginBend(nodes: Knot[], closed: boolean, start: Point) {
  let best = Infinity, first = 0, t = 0.5;
  const segments = closed ? nodes.length : nodes.length - 1;
  for (let i = 0; i < segments; i++) {
    const a = nodes[i], b = nodes[(i + 1) % nodes.length];
    const out = b.straight ? undefined : a.handle;
    const into = b.straight ? undefined : incoming(b);
    const distance = (v: number) => {
      const u = 1 - v, end = v * v * (3 - 2 * v);
      const offset = (axis: keyof Point) => a[axis] + (b[axis] - a[axis]) * end
        + 3 * u * v * (u * (out?.[axis] ?? 0) + v * (into?.[axis] ?? 0)) - start[axis];
      return offset("x") ** 2 + offset("y") ** 2;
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
    if (gap < best) { first = i; t = v; best = gap; }
  }
  const second = (first + 1) % nodes.length;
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
