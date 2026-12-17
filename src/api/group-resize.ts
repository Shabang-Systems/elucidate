import { subtree, type Insets } from "./frame";
import type { Box, Point, Scene } from "./scene";
import { directions, reflectedContent, type Handle } from "./selection";
import { defaultPath, defaultText } from "./style";
import { mirrorText } from "./transform";

export type GroupResize = { type: "resizeGroup"; id: string; handle: Handle; delta: Point };

export function groupBounds(items: Iterable<Box | undefined>) {
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
  for (const item of items) {
    if (!item) continue;
    x = Math.min(x, item.x);
    y = Math.min(y, item.y);
    right = Math.max(right, item.x + item.width);
    bottom = Math.max(bottom, item.y + item.height);
  }
  if (Number.isFinite(x)) return { x, y, width: right - x, height: bottom - y };
}

export function resizeGroup(scene: Scene, { id, handle, delta }: GroupResize) {
  const roots = scene.objectOrder.filter(key => scene.objects[key].groups?.includes(id));
  const world = new Map<string, Box>();
  for (const key of subtree(scene, roots)) {
    const o = scene.objects[key];
    const slide = o.parent && scene.slides[o.parent];
    world.set(key, { x: o.x + (slide ? slide.x : 0), y: o.y + (slide ? slide.y : 0), width: o.width, height: o.height });
  }
  const bounds = groupBounds(roots.map(key => world.get(key)));
  if (!bounds) return;
  const [hx, hy] = directions[handle];
  const dx = hx * bounds.width, dy = hy * bounds.height;
  const ratio = 1 + (delta.x * dx + delta.y * dy) / (dx * dx + dy * dy);
  if (!Number.isFinite(ratio)) return;
  const scale = Math.max(0.001, Math.abs(ratio));
  const px = bounds.x + (bounds.width - dx) / 2, py = bounds.y + (bounds.height - dy) / 2;
  const flip: [boolean, boolean] = [ratio < 0 && !!hx, ratio < 0 && !!hy];
  for (const [key, p] of world) {
    const o = scene.objects[key];
    o.x += px - p.x + scale * (flip[0] ? px - p.x - p.width : p.x - px);
    o.y += py - p.y + scale * (flip[1] ? py - p.y - p.height : p.y - py);
    o.width *= scale;
    o.height *= scale;
    if (o.sizing) {
      if (o.frame && world.has(o.frame)) {
        o.sizing.basisWidth *= scale;
        o.sizing.basisHeight *= scale;
        o.sizing.margin = o.sizing.margin.map(v => v * scale) as Insets;
      } else Object.assign(o.sizing, { width: "fixed", height: "fixed", basisWidth: o.width, basisHeight: o.height });
    }
    o.content = reflectedContent(o.content, flip);
    if (o.content.kind === "frame") {
      const f = o.content.layout;
      f.padding = f.padding.map(v => v * scale) as Insets;
      f.gapX *= scale;
      f.gapY *= scale;
      f.radius *= scale;
      if (flip[0] || flip[1]) f.mirror = [!!f.mirror?.[0] !== flip[0], !!f.mirror?.[1] !== flip[1]];
    }
    if (o.content.kind === "text") {
      o.content.autoSize = false;
      if (flip[0] || flip[1]) mirrorText(o, flip);
      const style = o.style ?? defaultText;
      const t = style.typography!;
      o.style = { ...style, typography: { ...t, size: Math.max(1, Math.min(1024, t.size * scale)),
        bulletGap: t.bulletGap === undefined ? undefined : Math.min(1024, t.bulletGap * scale) } };
    }
    if (o.content.kind === "path" && !o.style) o.style = { ...defaultPath };
    if (o.style) o.style.strokeWidth = Math.min(100, o.style.strokeWidth * scale);
  }
  scene.alignment = undefined;
}
