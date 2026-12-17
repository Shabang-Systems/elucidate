import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Scene } from "./scene";
import type { Camera } from "./slides";

export async function visibleSlide(scene: Scene & { viewport: Camera }, width: number, height: number) {
  const { x, y, zoom } = scene.viewport;
  if (isTauri()) return invoke<string | null>("animation_scope", { viewport: { x, y, zoom }, width, height });
  let best = 0;
  let owner: string | null = null;
  for (const id of scene.order) {
    const box = scene.slides[id];
    const w = Math.min(width, x + (box.x + box.width) * zoom) - Math.max(0, x + box.x * zoom);
    const h = Math.min(height, y + (box.y + box.height) * zoom) - Math.max(0, y + box.y * zoom);
    if (w > 0 && h > 0 && w * h >= best) { owner = id; best = w * h; }
  }
  return owner;
}
