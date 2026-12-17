import type { Build } from "./powerpoint-builds";
import type { Item } from "../components/scene";
import type { Box } from "../api/scene";
import type { SlidePatch } from "../api/import/write-slide";
import { shapePlan } from "../api/import/insert-shape";

export type EditableSlide = { patch: SlidePatch; scale: number; builds?: Build[] };

// Playback poses are in canvas coordinates. A PPTX uses one physical page
// size, with offsets measured from the top left of each slide.
export function editableSlide(layers: Item[], first: Pick<Box, "width" | "height">, builds?: Build[]): EditableSlide | undefined {
  const [page, ...objects] = layers;
  if (!page || page.kind !== "slide" || (page.opacity ?? 1) !== 1 ||
      (page.gradient && page.gradient.kind !== "none") ||
      Math.abs(page.width / page.height - first.width / first.height) > 1e-6) return;
  const scale = page.width / 12192000;
  const targets = new Set(builds?.flatMap(build => build.effects.map(effect => effect.target)));
  const insertions = [];
  for (const layer of objects) {
    if (!targets.delete(layer.id) && (layer.show === false || layer.opacity === 0)) continue;
    if (!layer.content) return;
    const item = { ...layer, show: true, parent: page.id, content: layer.content, x: layer.x - page.x, y: layer.y - page.y };
    if (!shapePlan(item, scale)) return;
    insertions.push({ key: layer.id, item });
  }
  if (targets.size) return;
  return { scale, builds, patch: { name: page.name, background: page.background ?? undefined, insertions } };
}
