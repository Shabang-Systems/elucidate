import { invoke, isTauri } from "@tauri-apps/api/core";
import { slideAt, type Point, type Scene } from "./scene";
import type { Camera } from "./slides";

export const canvasPointer: { current: Point | null } = { current: null };

export async function visibleSlide(scene: Scene & { viewport: Camera }, width: number, height: number, cursor?: Point | null) {
  const { x, y, zoom } = scene.viewport;
  const area = (id: string) => {
    const box = scene.slides[id];
    const w = Math.min(width, x + (box.x + box.width) * zoom) - Math.max(0, x + box.x * zoom);
    const h = Math.min(height, y + (box.y + box.height) * zoom) - Math.max(0, y + box.y * zoom);
    return Math.max(0, w) * Math.max(0, h);
  };
  let owner: string | null = null;
  if (isTauri()) owner = await invoke<string | null>("animation_scope", { viewport: { x, y, zoom }, width, height });
  else {
    let best = 0;
    for (const id of scene.order) {
      const visible = area(id);
      if (visible > 0 && visible >= best) { owner = id; best = visible; }
    }
  }
  if (!owner || !scene.slides[owner] || !cursor) return owner;
  const hovered = slideAt(scene, { x:(cursor.x-x)/zoom, y:(cursor.y-y)/zoom });
  return hovered && area(hovered) >= .9 * area(owner) ? hovered : owner;
}
