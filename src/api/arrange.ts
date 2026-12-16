import type { Point, Scene } from "./scene";

export type Arrangement = "left" | "centerX" | "right" | "top" | "centerY" | "bottom" | "spaceX" | "spaceY";

// Mirror Rust's world-space projection, including when members use different slide origins.
export function arrangedOrigins(state: Scene, ids: string[], action: Arrangement) {
  const vertical = ["top", "centerY", "bottom", "spaceY"].includes(action);
  const spacing = action === "spaceX" || action === "spaceY";
  const axis = vertical ? "y" : "x";
  const extent = vertical ? "height" : "width";
  const fraction = action === "centerX" || action === "centerY" ? 0.5 : action === "bottom" || action === "right" ? 1 : 0;
  const moves = new Map<string, Point>();
  if (!ids.length || (spacing && ids.length < 3)) return moves;
  const spans = [];
  let start = Infinity, end = -Infinity, total = 0;
  for (const id of ids) {
    const object = state.objects[id];
    if (!object) return moves;
    const base = object.parent === null ? null : state.slides[object.parent];
    const size = object[extent];
    if (ids.length === 1) {
      if (base) moves.set(id, { x: object.x, y: object.y, [axis]: (base[extent] - size) * fraction });
      return moves;
    }
    const origin = { x: object.x + (base?.x ?? 0), y: object.y + (base?.y ?? 0) };
    start = Math.min(start, origin[axis]);
    end = Math.max(end, origin[axis] + size);
    total += size;
    spans.push({ id, origin, size });
  }
  if (spacing) spans.sort((a, b) => a.origin[axis] - b.origin[axis]);
  const gap = (end - start - total) / (spans.length - 1);
  let cursor = start;
  for (const { id, origin, size } of spans) {
    const target = spacing ? cursor : start + (end - start - size) * fraction;
    if (Math.abs(target - origin[axis]) >= 1e-9) moves.set(id, { ...origin, [axis]: target });
    cursor += size + gap;
  }
  return moves;
}
