import { groupBounds, rotationPivot, type Member } from "./pivot";
import { subtree, type Insets } from "./frame";
import { reflectedContent } from "./selection";
import { defaultText } from "./style";
import type { Scene } from "./scene";

export type Transform = "flipX" | "flipY" | "left" | "right";

function insets([t, r, b, l]: Insets, action: Transform): Insets {
  switch (action) {
    case "left": return [r, b, l, t];
    case "right": return [l, t, r, b];
    case "flipX": return [t, l, b, r];
    case "flipY": return [b, r, t, l];
  }
}

export function mirrorText(object: Pick<Scene["objects"][string], "style">, [x, y]: [boolean, boolean], rotate = false) {
  const style = object.style ?? defaultText;
  const type = style.typography!;
  const [a, b] = type.mirror ?? [false, false];
  const mirror: [boolean, boolean] = [(rotate ? b : a) !== x, (rotate ? a : b) !== y];
  object.style = { ...style, typography: { ...type, mirror, transpose: !!type.transpose !== rotate } };
}

export function transformObjects(scene: Scene, ids: string[], action: Transform) {
  const rotate = action === "left" || action === "right";
  const x = action === "flipX" || action === "right";
  const flip: [boolean, boolean] = [x, !x];
  const world = new Map<string, Member>();
  const selected = new Set(ids);
  for (const id of subtree(scene, ids)) {
    const o = scene.objects[id];
    if (!o) return;
    const base = o.parent === null ? null : scene.slides[o.parent];
    const p = { x: o.x + (base?.x ?? 0), y: o.y + (base?.y ?? 0) };
    world.set(id, { ...p, width: o.width, height: o.height, rotation: o.rotation, content: o.content });
  }
  const items = [...selected].sort().map(id => world.get(id)!);
  const bounds = groupBounds(items);
  if (!bounds) return;
  const pivot = rotate ? rotationPivot(items) : { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  for (const [id, p] of world) {
    const o = scene.objects[id];
    const { width, height, content, sizing } = o;
    const dx = p.x + width / 2 - pivot.x;
    const dy = p.y + height / 2 - pivot.y;
    if (rotate) {
      o.width = height;
      o.height = width;
      if (sizing) {
        [sizing.width, sizing.height] = [sizing.height, sizing.width];
        [sizing.basisWidth, sizing.basisHeight] = [sizing.basisHeight, sizing.basisWidth];
      }
    }
    if (sizing) sizing.margin = insets(sizing.margin, action);
    o.x += (x ? -1 : 1) * (rotate ? dy : dx) - dx + (width - o.width) / 2;
    o.y += (x ? 1 : -1) * (rotate ? dx : dy) - dy + (height - o.height) / 2;
    if (content.kind === "text") mirrorText(o, flip, rotate);
    if (content.kind === "frame") {
      const f = content.layout;
      const [a, b] = f.mirror ?? [false, false];
      f.mirror = [(rotate ? b : a) !== x, (rotate ? a : b) === x];
      f.padding = insets(f.padding, action);
      if (rotate) {
        f.direction = f.direction === "row" ? "column" : "row";
        [f.gapX, f.gapY] = [f.gapY, f.gapX];
      }
    }
    if (rotate && content.kind === "image") {
      content.transpose = !content.transpose;
      if (content.mirror) content.mirror = [content.mirror[1], content.mirror[0]];
    }
    if (rotate && content.kind === "path") {
      content.nodes = content.nodes.map(({ x, y, handle, incoming, straight }) => ({
        incoming: incoming && { x: incoming.y, y: incoming.x },
        straight, x: y, y: x, handle: handle && { x: handle.y, y: handle.x },
      }));
    }
    if (rotate && content.kind === "circle" && content.arc) {
      content.arc = { ...content.arc, start: (450 - content.arc.start) % 360, sweep: -content.arc.sweep };
    }
    o.content = reflectedContent(content, flip);
  }
}
