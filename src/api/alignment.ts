import { lowerBound, matchSpacing, type Spacing } from "./spacing";
import type { Box, Point, Scene } from "./scene";

export type Anchor = [coordinate: number, start: number, end: number, slot: number, opposite: number];
type Index = { ids: string[]; x: Anchor[]; y: Anchor[] };
export type Alignment = { root: Index; slides: Record<string, Index> };
export type Match = { anchor: Anchor; offset: number; spacing?: Spacing; fit?: boolean };
export type Snap = { excluded: number | ReadonlySet<number>; x?: Match; y?: Match; base: Point; index: Index; origin: Point };

// Browser-only documents and optimistic edits have no accepted Rust snapshot yet.
export function buildIndex(entries: [string, Box][]): Index {
  const index: Index = { ids: [], x: [], y: [] };
  for (const [id, { x, y, width, height }] of entries) {
    const slot = index.ids.push(id) - 1;
    for (const fraction of [0, 0.5, 1]) {
      index.x.push([x + width * fraction, y, y + height, slot, x + width * (1 - fraction)]);
      index.y.push([y + height * fraction, x, x + width, slot, y + height * (1 - fraction)]);
    }
  }
  for (const axis of [index.x, index.y]) axis.sort((a, b) => a[0] - b[0]);
  return index;
}

export function buildAlignment(scene: Scene): Alignment {
  const root: [string, Box][] = [];
  const slides: Record<string, Index> = {};
  for (const id of scene.order) {
    const slide = scene.slides[id];
    root.push([id, slide]);
    const local: [string, Box][] = [[id, { ...slide, x: 0, y: 0 }]];
    for (const child of slide.children) local.push([child, scene.objects[child]]);
    slides[id] = buildIndex(local);
  }
  for (const id of scene.objectOrder) {
    if (scene.objects[id].parent === null) root.push([id, scene.objects[id]]);
  }
  return { root: buildIndex(root), slides };
}

function nearestAnchor(axis: Anchor[], excluded: Snap["excluded"], point: number, radius: number,
  accepts: (anchor: Anchor) => boolean) {
  let best: Anchor | undefined;
  for (let i = lowerBound(axis, point - radius); i < axis.length && axis[i][0] <= point + radius; i++) {
    const anchor = axis[i];
    if (typeof excluded === "number" ? excluded === anchor[3] : excluded.has(anchor[3])) continue;
    const distance = Math.abs(anchor[0] - point);
    if (distance > radius || !accepts(anchor)) continue;
    radius = distance;
    best = anchor;
  }
  return best;
}

function matchAxis(axis: Anchor[], excluded: number | ReadonlySet<number>, start: number, size: number,
  near: number, far: number, zoom: number, held?: Match, preferEdges = false): Match | undefined {
  // A centerline must not leave a hairline gap between adjacent frames.
  if (preferEdges) {
    const overlaps = ([at, from, to, , opposite]: Anchor) => at !== opposite && near < to && far > from;
    const leading = nearestAnchor(axis, excluded, start, 4 / zoom, overlaps);
    const trailing = nearestAnchor(axis, excluded, start + size, 4 / zoom, overlaps);
    if (leading && (!trailing || Math.abs(leading[0] - start) <= Math.abs(trailing[0] - start - size))) {
      return { anchor: leading, offset: 0 };
    }
    if (trailing) return { anchor: trailing, offset: size };
  }
  const heldDistance = held ? Math.abs(held.anchor[0] - start - held.offset) * zoom : Infinity;
  const locked = held && !held.spacing && heldDistance <= 8 ? held : undefined;
  if (locked && locked.offset === size / 2 && locked.anchor[0] === locked.anchor[4]) return locked;
  let best = matchSpacing(axis, excluded, start, size, (near + far) / 2, zoom, held);
  if (best && held?.spacing && Math.abs(best.anchor[0] - best.offset - held.anchor[0] + held.offset) * zoom < 0.01) return best;
  let score = best ? Math.abs(best.anchor[0] - start - best.offset) * zoom : Infinity;
  const radius = 4 / zoom;
  for (const offset of [size / 2, 0, size]) {
    const center = start + offset;
    const low = lowerBound(axis, center - radius);
    for (let i = low; i < axis.length && axis[i][0] <= center + radius; i++) {
      const [coordinate, from, to, slot] = axis[i];
      if (typeof excluded === "number" ? slot === excluded : excluded.has(slot)) continue;
      const gap = Math.max(0, near - to, from - far) * zoom;
      const distance = Math.abs(coordinate - center) * zoom;
      const centered = offset === size / 2 && coordinate === axis[i][4];
      // A neighboring edge can be within release range even at exact center.
      if (locked && (!centered || distance > heldDistance)) continue;
      // Prefer nearby peers when competing lines are within a pixel.
      const cost = distance + gap / (gap + 100);
      if (cost > score + 1e-6 || (cost >= score - 1e-6 && (!centered || best?.spacing))) continue;
      score = cost;
      best = { anchor: axis[i], offset };
    }
  }
  if (locked && (!best || best.spacing)) return locked;
  return best;
}

export function snapBox(box: Box, index: Index, base: Point, zoom: number,
  excluded: number | ReadonlySet<number>, previous?: Snap, preferEdges = false): Snap {
  const held = previous?.index === index ? previous : undefined;
  const left = box.x - base.x;
  const top = box.y - base.y;
  const x = matchAxis(index.x, excluded, left, box.width, top, top + box.height, zoom, held?.x, preferEdges);
  const y = matchAxis(index.y, excluded, top, box.height, left, left + box.width, zoom, held?.y, preferEdges);
  const origin = {
    x: x ? base.x + x.anchor[0] - x.offset : box.x,
    y: y ? base.y + y.anchor[0] - y.offset : box.y,
  };
  return { x, y, origin, base, index, excluded };
}

// Drawing can capture both ends. A resize only moves the handle's own edges.
export function snapEdges(box: Box, context: Snap, zoom: number, handle?: readonly [number, number], container?: Box) {
  const { index, excluded, base } = context;
  const snap = { ...context, origin: { ...context.origin } };
  const bounds = { ...box };
  for (const axis of ["x", "y"] as const) {
    const size = axis === "x" ? "width" : "height";
    const direction = handle?.[axis === "x" ? 0 : 1];
    // Prefer the immediate flex container over coincident slide and sibling
    // anchors. The solver can pin the opposite edge during a left/top resize.
    if (container && direction && Math.abs(bounds[size] - container[size]) * zoom <= 4) {
      const cross = axis === "x" ? "y" : "x";
      const span = axis === "x" ? "height" : "width";
      const offset = direction > 0 ? container[size] : 0;
      const start = container[axis] - base[axis];
      const near = container[cross] - base[cross];
      bounds[axis] = snap.origin[axis] = container[axis];
      bounds[size] = container[size];
      snap[axis] = { fit: true, anchor: [start + offset, near, near + container[span], -1, start + container[size] - offset], offset };
      continue;
    }
    const anchors = index[axis];
    for (const side of [-1, 1]) {
      if (direction !== undefined && direction !== side) continue;
      const point = bounds[axis] - base[axis] + (side > 0 ? bounds[size] : 0);
      const best = nearestAnchor(anchors, excluded, point, 4 / zoom,
        anchor => bounds[size] + side * (anchor[0] - point) >= 1);
      if (!best) continue;
      bounds[size] += side * (best[0] - point);
      if (side < 0) bounds[axis] = base[axis] + best[0];
      snap.origin[axis] = bounds[axis];
      snap[axis] = { anchor: best, offset: side > 0 ? bounds[size] : 0 };
    }
  }
  return { snap, bounds };
}
