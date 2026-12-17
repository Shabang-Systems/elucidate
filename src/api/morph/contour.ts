import type { Point } from "../scene";

export type Contour = { points: Point[]; closed: boolean };
type Span = [Point[], Point[]];

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
export const mix = (a: number, b: number, t: number) => a + t * (b - a);

export function shortestTurn(from: number, to: number) {
  const delta = (to - from) % 360;
  return Math.abs(delta) > 180 ? delta - Math.sign(delta) * 360 : delta;
}

export function mixAngle(from: number, to: number, t: number) {
  return t === 1 ? to : from + t * shortestTurn(from, to);
}

// Uniform arc-length correspondence keeps long straight edges from collapsing
// into a short curve merely because it has more samples.
function sample(points: Point[], count: number) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i - 1], points[i]));
  let i = 1;
  return Array.from({ length: count + 1 }, (_, k) => {
    const goal = lengths[lengths.length - 1] * k / count;
    while (i + 1 < lengths.length && lengths[i] < goal) i++;
    if (i >= lengths.length) return points[0];
    const a = points[i - 1], b = points[i];
    const fraction = (goal - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
    return { x: mix(a.x, b.x, fraction), y: mix(a.y, b.y, fraction) };
  });
}

function winding(points: Point[]) {
  return points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length];
    return sum + p.x * q.y - p.y * q.x;
  }, 0);
}

export function matchContours(a: Contour, b: Contour, anchors: [number, number][] = []): Span[] {
  const closed = a.closed && b.closed;
  const start = a.points, end = b.points;
  if (!start.length || !end.length) return [];
  const reverse = closed
    ? winding(start) * winding(end) < 0
    : distance(start[0], end[0]) + distance(start[start.length - 1], end[end.length - 1])
      > distance(start[0], end[end.length - 1]) + distance(start[start.length - 1], end[0]);
  const target = reverse ? end.slice().reverse() : end;
  const pins = anchors.filter(([x, y]) => start[x] && end[y]).map(([x, y]) =>
    [x, reverse ? end.length - 1 - y : y]).sort(([x], [y]) => x - y);
  if (!closed) pins.unshift([0, 0]);
  if (!pins.length) {
    // Minimize the cyclic offset once per pair, independently of scrub direction.
    const source = sample([...start, start[0]], 64);
    const dest = sample([...target, target[0]], 64);
    let best = Infinity, index = 0;
    for (let i = 0; i < 64; i++) {
      let cost = 0;
      for (let j = 0; j < 64; j++) cost += distance(source[j], dest[(i + j) % 64]) ** 2;
      if (cost < best) { best = cost; index = i; }
    }
    const origin = dest[index];
    const closest = target.reduce((best, p, i) => distance(p, origin) < distance(target[best], origin) ? i : best, 0);
    pins.push([0, closest]);
  }
  const [sx, sy] = pins[0];
  if (closed) for (const p of pins) if (p[1] < sy) p[1] += target.length;
  pins.push(closed ? [sx + start.length, sy + target.length] : [start.length - 1, target.length - 1]);
  const from = closed ? start.concat(start) : start, to = closed ? target.concat(target) : target;
  const spans: Span[] = [];
  let [x, y] = pins[0];
  for (const [nx, ny] of pins.slice(1)) {
    if (nx < x || ny < y || (nx === x && ny === y)) continue;
    const n = Math.min(512, Math.max(nx - x, ny - y));
    spans.push([sample(from.slice(x, nx + 1), n), sample(to.slice(y, ny + 1), n)]);
    [x, y] = [nx, ny];
  }
  return spans;
}

export function contourPath(spans: Span[], progress: number, closed: boolean) {
  let d = "";
  for (const [a, b] of spans) {
    for (let i = d ? 1 : 0; i < a.length; i++) {
      d += (d ? "L" : "M") + mix(a[i].x, b[i].x, progress).toFixed(2) + " " + mix(a[i].y, b[i].y, progress).toFixed(2);
    }
  }
  return d && closed ? d + "Z" : d;
}
