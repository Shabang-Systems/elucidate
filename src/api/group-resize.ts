import { scaledTile } from "./media/tile";
import { groupBounds, rotationPivot, type Member } from "./pivot";
import { subtree, type Insets } from "./frame";
import type { Box, Point, Scene } from "./scene";
import { directions, reflectedContent, type Handle } from "./selection";
import { defaultPath, defaultText } from "./style";
import { mirrorText } from "./transform";

export type GroupResize = { type: "resizeGroup"; scale?: boolean; proportional?: boolean; single?: boolean; id: string; handle: Handle; delta: Point };

export type SelectionTransform = { type: "transformSelection"; ids: string[]; field: "x" | "y" | "rotation" | "opacity"; value: number };

export function transformSelection(scene: Scene, edit: GroupResize | SelectionTransform) {
  const roots = edit.type === "transformSelection" ? edit.ids : edit.single ? [edit.id] : scene.objectOrder.filter(key => scene.objects[key].groups?.includes(edit.id));
  const world = new Map<string, Member>();
  for (const key of subtree(scene, roots)) {
    const o = scene.objects[key];
    const slide = o.parent && scene.slides[o.parent];
    world.set(key, { content: o.content, rotation: o.rotation, x: o.x + (slide ? slide.x : 0), y: o.y + (slide ? slide.y : 0), width: o.width, height: o.height });
  }
  const bounds = groupBounds(roots.map(key => world.get(key)));
  if (!bounds) return;
  scene.alignment = undefined;
  if (edit.type === "transformSelection") {
    const { field, value } = edit;
    const angle = value * Math.PI / 180;
    const pivot = field === "rotation" ? rotationPivot([...roots].sort().map(key => world.get(key)!)) : undefined;
    for (const [key, p] of world) {
      const o = scene.objects[key];
      if (field === "opacity") o.opacity = value;
      else if (pivot) {
        const dx = p.x + p.width / 2 - pivot.x;
        const dy = p.y + p.height / 2 - pivot.y;
        o.x += (Math.cos(angle) - 1) * dx - Math.sin(angle) * dy;
        o.y += Math.sin(angle) * dx + (Math.cos(angle) - 1) * dy;
        o.rotation = (o.rotation ?? 0) + value;
      } else if (field === "x" || field === "y") o[field] += value;
    }
    return;
  }
  const transform = groupScale(bounds, edit);
  if (!transform) return;
  const { width: sx, height: sy, px, py, flip } = transform;
  for (const [key, p] of world) {
    const o = scene.objects[key];
    const scale = Math.min(sx, sy);
    const circle = o.content.kind === "circle";
    o.width *= circle ? scale : sx;
    o.height *= circle ? scale : sy;
    const x = p.x + p.width / 2 - px, y = p.y + p.height / 2 - py;
    o.x += px + (flip[0] ? -sx : sx) * x - o.width / 2 - p.x;
    o.y += py + (flip[1] ? -sy : sy) * y - o.height / 2 - p.y;
    if (o.sizing) {
      if (o.frame && world.has(o.frame)) {
        o.sizing.basisWidth *= sx;
        o.sizing.basisHeight *= sy;
        if (edit.scale) o.sizing.margin = o.sizing.margin.map(v => v * scale) as Insets;
      } else Object.assign(o.sizing, { width: "fixed", height: "fixed", basisWidth: o.width, basisHeight: o.height });
    }
    o.content = reflectedContent(o.content, flip);
    if (o.content.kind === "frame") {
      const f = o.content.layout;
      if (edit.scale) {
        f.padding = f.padding.map(v => v * scale) as Insets;
        f.gapX *= scale;
        f.gapY *= scale;
        f.radius *= scale;
      }
      if (flip[0] || flip[1]) f.mirror = [!!f.mirror?.[0] !== flip[0], !!f.mirror?.[1] !== flip[1]];
    }
    if (o.content.kind === "text") {
      o.content.autoSize = false;
      if (flip[0] || flip[1]) mirrorText(o, flip);
      if (!edit.scale) continue;
      const style = o.style ?? defaultText;
      const t = style.typography!;
      o.style = { ...style, typography: { ...t, size: Math.max(1, Math.min(1024, t.size * scale)),
        ...(t.letterSpacing && { letterSpacing: Math.max(-1024, Math.min(1024, t.letterSpacing * scale)) }),
        runs: t.runs?.map(run => ({ ...run,
          ...(run.letterSpacing && { letterSpacing: Math.max(-1024, Math.min(1024, run.letterSpacing * scale)) }),
          ...(run.size && { size: Math.max(1, Math.min(1024, run.size * scale)) }),
          ...(run.strokeWidth && { strokeWidth: Math.min(100, run.strokeWidth * scale) }),
        })),
        bulletGap: t.bulletGap === undefined ? undefined : Math.min(1024, t.bulletGap * scale) } };
    }
    if (!edit.scale) continue;
    if (o.content.kind === "path" && !o.style) o.style = { ...defaultPath };
    if (o.content.kind === "image" && o.content.tile)
      o.content = { ...o.content, tile: scaledTile(o.content.tile, scale) };
    if (o.style) {
      o.style.strokeWidth = Math.min(100, o.style.strokeWidth * scale);
      if (o.style.radius !== undefined) o.style.radius = Math.min(10000, o.style.radius * scale);
    }
  }
}

export function groupScale(bounds: Box, { handle, delta, scale, proportional }: GroupResize) {
  const [hx, hy] = directions[handle];
  const dx = hx * bounds.width, dy = hy * bounds.height;
  const ratio = 1 + (delta.x * dx + delta.y * dy) / (dx * dx + dy * dy);
  if (!Number.isFinite(ratio)) return;
  const x = scale || proportional ? ratio : dx ? 1 + delta.x / dx : 1;
  const y = scale || proportional ? ratio : dy ? 1 + delta.y / dy : 1;
  const px = bounds.x + (bounds.width - dx) / 2, py = bounds.y + (bounds.height - dy) / 2;
  const flip: [boolean, boolean] = [x < 0 && !!hx, y < 0 && !!hy];
  return { width: Math.max(0.001, Math.abs(x)), height: Math.max(0.001, Math.abs(y)), px, py, flip };
}
