import type { Point, Scene } from "./scene";

export function slideAt(scene: Scene, point: Point) {
  for (let i = scene.order.length - 1; i >= 0; i--) {
    const key = scene.order[i];
    const { x, y, width, height } = scene.slides[key];
    if (point.x >= x && point.x < x + width && point.y >= y && point.y < y + height) return key;
  }
  return null;
}

export function placeObject(state: Scene, id: string, origin: Point, point?: Point) {
  const object = state.objects[id];
  if (!object) return;
  const parent = slideAt(state, point ?? { x: origin.x + object.width / 2, y: origin.y + object.height / 2 });
  placeOnSlide(state, id, origin, parent);
}

function placeOnSlide(state: Scene, id: string, origin: Point, parent: string | null) {
  const object = state.objects[id];
  if (parent !== object.parent) {
    if (object.parent !== null) {
      const old = state.slides[object.parent];
      old.children = old.children.filter(child => child !== id);
    }
    if (parent !== null) state.slides[parent].children.push(id);
    object.parent = parent;
  }
  const base = parent === null ? null : state.slides[parent];
  object.x = origin.x - (base?.x ?? 0);
  object.y = origin.y - (base?.y ?? 0);
}

// Frame children store slide coordinates. Apply the same world displacement
// in the release action, before the native layout result reaches the store.
export function moveObjects(state: Scene, ids: string[], delta: Point, pointer?: Point) {
  const frames = ids.some(id => state.objects[id]?.content.kind === "frame");
  const moving = new Set(ids);
  for (const id of frames ? state.objectOrder : moving) {
    const item = state.objects[id];
    if (!item) continue;
    const ancestor = item.frame && moving.has(item.frame) ? state.objects[item.frame] : undefined;
    if (!ancestor && !moving.has(id)) continue;
    const base = item.parent === null ? null : state.slides[item.parent];
    const origin = { x: (base?.x ?? 0) + item.x + delta.x, y: (base?.y ?? 0) + item.y + delta.y };
    if (ancestor) {
      moving.add(id);
      placeOnSlide(state, id, origin, ancestor.parent);
    } else placeObject(state, id, origin, pointer);
  }
}
