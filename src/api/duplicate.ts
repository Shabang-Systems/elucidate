import type { Point, Scene } from "./scene";
import { placeObject } from "./membership";

export type Duplicate = {
  type: "duplicate";
  copies: Record<string, string>;
  groupCopies?: Record<string, string>;
  delta: Point;
  pointer: Point;
  absolute?: boolean;
};

// Copy in paint order. A child copied with its frame keeps its local coordinates.
export function duplicate(state: Scene, { copies, groupCopies = {}, delta, pointer }: Duplicate) {
  const sources = state.objectOrder.filter(id => copies[id]);
  const single = Object.keys(copies).length === 1;
  for (const source of state.order.filter(id => copies[id])) {
    const slide = state.slides[source];
    const id = copies[source];
    state.slides[id] = { ...slide, x: slide.x + delta.x, y: slide.y + delta.y,
      children: slide.children.map(child => copies[child]) };
    state.order.push(id);
  }
  for (const source of sources) {
    const object = state.objects[source];
    const id = copies[source];
    const parent = object.parent === null ? null : copies[object.parent] ?? null;
    state.objectOrder.push(id);
    const frame = object.frame && copies[object.frame];
    const groups = object.groups?.map(group => groupCopies[group]).filter(Boolean);
    state.objects[id] = { ...object, groups, parent, frame, sizing: frame ? object.sizing : undefined };
    if (parent !== null) continue;
    const base = object.parent === null ? null : state.slides[object.parent];
    const origin = { x: (base?.x ?? 0) + object.x + delta.x, y: (base?.y ?? 0) + object.y + delta.y };
    placeObject(state, id, origin, single ? pointer : undefined);
  }
}
