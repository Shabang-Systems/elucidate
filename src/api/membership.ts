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
