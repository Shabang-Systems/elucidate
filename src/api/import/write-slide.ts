import type { TileSize } from "./tile-size";
import { pageInsertion } from "./page-field";
import type { Scene } from "../scene";
import type { Addresses } from "./original";
import { equivalent } from "../equivalent";
import { property, writeFill } from "./write-paint";
import { groupSpans, insertGroup } from "./write-groups";
import { insertShape } from "./insert-shape";
import { shapeStack, writeStack, type StackPatch } from "./write-stack";
import { child } from "./xml";

type Caption = { key: string; group: string; item: Scene["objects"][string] };
export type Insertion = { extent?: TileSize; pageNumber?: boolean; caption?: Caption; key?: string; name?: string; item: Scene["objects"][string]; before?: string };
export type SlidePatch = { stack?: StackPatch; detachArtwork?: boolean; notes?: string; name?: string | null; background?: string; gradient?: Scene["slides"][string]["gradient"]; insertions?: Insertion[]; replacements?: Map<string, Insertion["item"][]> };

// Canvas placement is local to Elucidate. The slide's contents are already
// in slide coordinates, so moving a page never moves the shapes in its XML.
export function slideEdits(original: Scene, scene: Scene, addresses: Addresses) {
  const edits = new Map<string, SlidePatch>();
  if (!equivalent(original.order, scene.order)) return;
  const existingGroups = new Set(original.objectOrder.flatMap(id => original.objects[id].groups ?? []));
  for (const [index, id] of scene.order.entries()) {
    const before = original.slides[id], after = scene.slides[id];
    if (!before || !after || !addresses[id]) return;
    const { x, y, name, background, gradient } = after;
    const children = after.children.filter(key => original.objects[key]);
    if (!equivalent({ ...before, children, x, y, name, background, gradient, notes: after.notes }, { ...after, background, gradient, children, notes: after.notes })) return;
    const patch: SlidePatch = {};
    if (!equivalent(before.children,after.children)) {
      const source = shapeStack(before.children,addresses), target = shapeStack(after.children,addresses);
      if (!source || !target || before.children.some(key => !addresses[key] ||
          (scene.objects[key] && scene.objects[key].parent !== id))) return;
      for (const [shape, members] of target) {
        if (!equivalent(source.get(shape),members)) return;
      }
      const order = new Map([...target.keys()].map((key,i) => [key,i]));
      const removed = new Set([...source.keys()].filter(key => !target.has(key)));
      if (removed.size || !equivalent([...source.keys()],[...target.keys()])) patch.stack = {order,removed};
    }
    // Materialize shared artwork only on the page where it changed. The
    // source master, layout and every other slide remain untouched.
    const surfaceChanged = background !== before.background || !equivalent(gradient, before.gradient);
    const picture = addresses[before.children[0]]?.inherited === "background";
    const detach = (picture && surfaceChanged) || before.children.some((key, i) => addresses[key]?.inherited &&
      (after.children[i] !== key || !equivalent(original.objects[key], scene.objects[key])));
    if (detach) patch.detachArtwork = true;
    if (detach || children.length !== after.children.length) {
      const insertions: Insertion[] = [];
      let anchor: string | undefined;
      for (let i = after.children.length - 1; i >= 0; i--) {
        const key = after.children[i];
        if (addresses[key]?.inherited) {
          if (detach) insertions.push({ ...pageInsertion(scene, key, scene.objects[key], index + 1), before: anchor });
        } else if (original.objects[key]) {
          anchor = addresses[key]?.shape;
          if (!anchor) return;
        } else {
          const item = scene.objects[key];
          if (!item || item.parent !== id || item.groups?.some(group => existingGroups.has(group))) return;
          insertions.push({ ...pageInsertion(scene, key, item, index + 1), before: anchor });
        }
      }
      patch.insertions = insertions.reverse();
    }
    if (before.notes !== after.notes) patch.notes = after.notes ?? "";
    if (name !== before.name) patch.name = name;
    // Replace the original fill when the image becomes a local shape.
    if (surfaceChanged || (picture && detach)) {
      patch.background = background ?? "#FFFFFF";
      patch.gradient = gradient;
    }
    if (Object.keys(patch).length) edits.set(addresses[id].part, patch);
  }
  return edits;
}

export function writeSlide(doc: Element, slide: SlidePatch, scale = 1, links?: Map<string, string>, ids?: Map<string, number>) {
  const surface = child(doc, "cSld");
  if (!surface) return false;
  if (slide.detachArtwork) doc.setAttribute("showMasterSp", "0");
  if (slide.name === null) surface.removeAttribute("name");
  else if (slide.name !== undefined) surface.setAttribute("name", slide.name);
  if (slide.background) {
    const background = property(surface, "bg", []);
    child(background, "bgRef")?.remove();
    writeFill(property(background, "bgPr", []), slide.background, slide.gradient);
  }
  if (slide.stack) {
    const tree = child(surface,"spTree");
    if (!tree) return false;
    const {order,removed} = slide.stack;
    if (removed.size) for (const ref of doc.querySelectorAll("[spid],stCxn,endCxn")) {
      if (removed.has(ref.getAttribute("spid") ?? ref.getAttribute("id") ?? "")) return false;
    }
    const pending = new Set(removed);
    const actual = writeStack(tree,{order,removed:pending});
    if (pending.size || !equivalent(actual,[...order.keys()])) return false;
  }
  if (slide.insertions || slide.replacements) {
    const tree = child(surface, "spTree");
    if (!tree) return false;
    // IDs are local to a slide and include non-rendering placeholders.
    const nodes = new Map<string, Element>();
    let next = 1;
    for (const meta of tree.getElementsByTagNameNS("*", "cNvPr")) {
      const id = meta.getAttribute("id");
      const shape = meta.parentElement?.parentElement;
      if (!id || !shape) continue;
      next = Math.max(next, Number(id) + 1);
      if (shape.parentElement === tree) nodes.set(id, shape);
    }
    const spans = groupSpans(slide.insertions ?? []);
    const groups = new Map<string, Element>();
    for (const addition of slide.insertions ?? []) {
      let before = addition.before ? nodes.get(addition.before) : undefined;
      if (addition.before && !before) return false;
      let parent = tree;
      for (const key of addition.item.groups ?? []) {
        const span = spans.get(key);
        if (!span) continue;
        if (!groups.has(key)) {
          ids?.set(key, next);
          groups.set(key, insertGroup(parent, span.members, next++, scale, before));
        }
        parent = groups.get(key)!;
        before = undefined;
      }
      if (addition.key) ids?.set(addition.key, next);
      if (addition.caption) {
        ids?.set(addition.caption.key, next);
        ids?.set(addition.caption.group, next);
      }
      if (!insertShape(parent, addition, next++, scale, before, links)) return false;
    }
    for (const [id, members] of slide.replacements ?? []) {
      const source = nodes.get(id);
      if (!source) return false;
      const group = insertGroup(tree, members, Number(id), scale, source);
      const meta = child(child(source,"nvSpPr") ?? child(source,"nvGraphicFramePr"),"cNvPr");
      if (meta) child(child(group,"nvGrpSpPr"),"cNvPr")!.replaceWith(meta.cloneNode(true));
      for (const item of members) {
        if (!insertShape(group, {item}, next++, scale)) return false;
      }
      source.remove();
    }
  }
  return true;
}
