import type { Scene } from "./scene";
import { savedStyle, hasFill } from "./selection-style";

export function pageColors(objects: Scene["objects"], ids: string[], parent: string | null) {
  const colors = new Set<string>();
  for (const id of ids) {
    const object = objects[id];
    if (object.parent !== parent) continue;
    const style = savedStyle(object);
    if (style.gradient && style.gradient.kind !== "none") {
      colors.add(style.gradient.color);
      for (const stop of style.gradient.stops ?? []) colors.add(stop.color);
    }
    if (style.background) colors.add(style.background.toUpperCase());
    if (hasFill(object)) colors.add(style.fill.toUpperCase());
    if (style.strokeWidth > 0) colors.add(style.stroke.toUpperCase());
  }
  return [...colors];
}
