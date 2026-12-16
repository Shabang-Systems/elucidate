import type { Anchor, Match } from "./alignment";

// The first entry at or beyond a coordinate, or just past it for reverse traversal.
export function lowerBound(axis: Anchor[], value: number, after = false) {
  let low = 0;
  let high = axis.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    const coordinate = axis[mid][0];
    if (coordinate < value || (after && coordinate === value)) low = mid + 1;
    else high = mid;
  }
  return low;
}

type Side = -1 | 1;
type Gap = [number, number];
export type Spacing = { gaps: Gap[]; cross: number };

export function matchSpacing(axis: Anchor[], excluded: number | ReadonlySet<number>, start: number, size: number,
  cross: number, zoom: number, held?: Match): Match | undefined {
  // Only consider neighbors crossing the moving item's centerline. The opposite
  // edge lets us skip across a neighbor without comparing every pair of boxes.
  const neighbor = (edge: number, side: Side, limit = Infinity) => {
    const first = side === 1 ? lowerBound(axis, edge) : lowerBound(axis, edge, true) - 1;
    for (let i = first; i >= 0 && i < axis.length; i += side) {
      const [at, near, far, slot, opposite] = axis[i];
      if (Math.abs(at - edge) > limit) break;
      if ((typeof excluded === "number" ? slot !== excluded : !excluded.has(slot)) && near <= cross && cross <= far && (opposite - at) * side > 0) {
        return axis[i];
      }
    }
  };
  const left = neighbor(start, -1);
  const right = neighbor(start + size, 1);
  let best: Match | undefined;
  let score = Infinity;
  const consider = (anchor: Anchor, origin: number, gap: number) => {
    const distance = Math.abs(origin - start) * zoom;
    const retained = held?.spacing && Math.abs(held.anchor[0] - held.offset - origin) * zoom < 0.01;
    if (gap * zoom < 1 || distance > (retained ? 8 : 4)) return;
    const cost = retained ? -1 : distance;
    if (cost >= score) return;
    const gaps: Gap[] = [];
    const tolerance = 0.5 / zoom;
    for (const side of [-1, 1] as const) {
      let edge = side === -1 ? origin : origin + size;
      let next = side === -1 ? left : right;
      while (next && Math.abs((next[0] - edge) * side - gap) <= tolerance) {
        gaps.push(side === 1 ? [edge, next[0]] : [next[0], edge]);
        edge = next[4];
        next = neighbor(edge, side, gap + tolerance);
      }
    }
    if (gaps.length < 2) return;
    score = cost;
    best = { anchor, offset: anchor[0] - origin, spacing: { gaps, cross } };
  };
  if (left && right) {
    const gap = (right[0] - left[0] - size) / 2;
    consider(left, left[0] + gap, gap);
  }
  for (const side of [-1, 1] as const) {
    const adjacent = side === -1 ? left : right;
    if (!adjacent) continue;
    const outer = neighbor(adjacent[4], side);
    if (!outer) continue;
    const gap = (outer[0] - adjacent[4]) * side;
    consider(adjacent, side === -1 ? adjacent[0] + gap : adjacent[0] - gap - size, gap);
  }
  return best;
}
