import type { Scene } from "../scene";
import type { Addresses } from "./original";
import { equivalent } from "./equivalent";
import { property, writeFill } from "./write-paint";
import { child } from "./xml";

type SlidePatch = { name?: string | null; background?: string };

// Canvas placement is local to Elucidate. The slide's contents are already
// in slide coordinates, so moving a page never moves the shapes in its XML.
export function slideEdits(original: Scene, scene: Scene, addresses: Addresses) {
  const edits = new Map<string, SlidePatch>();
  if (!equivalent(original.order, scene.order)) return;
  for (const id of scene.order) {
    const before = original.slides[id], after = scene.slides[id];
    if (!before || !after || !addresses[id]) return;
    const { x, y, name, background } = after;
    if (!equivalent({ ...before, x, y, name, background }, { ...after, background })) return;
    const patch: SlidePatch = {};
    if (name !== before.name) patch.name = name;
    if (background !== before.background) {
      if (!background) return;
      patch.background = background;
    }
    if (Object.keys(patch).length) edits.set(addresses[id].part, patch);
  }
  return edits;
}

export function writeSlide(doc: Element, slide: SlidePatch) {
  const surface = child(doc, "cSld");
  if (!surface) return false;
  if (slide.name === null) surface.removeAttribute("name");
  else if (slide.name !== undefined) surface.setAttribute("name", slide.name);
  if (slide.background) {
    const background = property(surface, "bg", []);
    child(background, "bgRef")?.remove();
    writeFill(property(background, "bgPr", []), slide.background);
  }
  return true;
}
