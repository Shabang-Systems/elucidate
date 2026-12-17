import { groupBounds } from "../../api/pivot";
import type { Box } from "../../api/scene";
import type { Item } from "../../components/scene";

// A page is one render unit. This keeps clip ancestors, PDF runs and glass
// backdrops intact. Loose artwork belongs to its outermost frame.
export function indexArtwork(items: Item[]) {
  const roots = new Map<string, string>();
  const slides = new Map<string, Item[]>();
  const units = new Map<string, Box>();
  for (const item of items) {
    if (item.kind === "slide") slides.set(item.id, []);
    else if (item.parent) slides.get(item.parent)?.push(item);
    const root = item.parent ?? (item.frame && roots.get(item.frame)) ?? item.groups?.[0] ?? item.id;
    roots.set(item.id, root);
    const box = groupBounds([item]) ?? item;
    const style = item.style;
    const pad = (style?.strokeWidth ?? 0) / 2 + (style?.effect && style.effect !== "none" ? (style.blur ?? 12) * 3 : 0);
    const old = units.get(root);
    const x = Math.min(old?.x ?? Infinity, box.x - pad);
    const y = Math.min(old?.y ?? Infinity, box.y - pad);
    units.set(root, { x, y,
      width: Math.max(old ? old.x + old.width : -Infinity, box.x + box.width + pad) - x,
      height: Math.max(old ? old.y + old.height : -Infinity, box.y + box.height + pad) - y });
  }
  return { items, roots, units, slides };
}

export function visibleArtwork(index: ReturnType<typeof indexArtwork>, view: Box,
  selected: readonly string[], moving?: ReadonlySet<string>, margin = 0, zoom = 1) {
  const { units, roots, items } = index;
  const compact = new Set<string>();
  const keep = new Set<string>();
  const peripheral = new Set<string>();
  const intersects = (box: Box, dx: number, dy: number) =>
    box.x <= view.x + view.width + dx && box.y <= view.y + view.height + dy &&
    box.x + box.width >= view.x - dx && box.y + box.height >= view.y - dy;
  for (const [id, box] of units) {
    if (!intersects(box, margin, margin)) continue;
    keep.add(id);
    if (index.slides.has(id) && intersects(box, 0, 0)) compact.add(id);
    if (!intersects(box, -view.width / 4, -view.height / 4)) peripheral.add(id);
  }
  if (compact.size < 12) compact.clear();
  else for (const id of keep) if (index.slides.has(id)) compact.add(id);
  const thumbnails = new Map<string, Item[]>();
  for (const id of keep) {
    const children = index.slides.get(id);
    if (children && (zoom <= .09 || (compact.has(id) && (zoom <= .16 || zoom <= .25 && peripheral.has(id))))) {
      thumbnails.set(id, children);
    }
  }
  const pin = (id: string) => {
    const root = roots.get(id);
    if (root !== undefined) {
      keep.add(root);
      peripheral.delete(root);
      compact.delete(root);
      thumbnails.delete(root);
    }
  };
  selected.forEach(pin);
  moving?.forEach(pin);
  return {
    items: !thumbnails.size && keep.size === units.size ? items : items.filter(item =>
      keep.has(roots.get(item.id)!) && !(item.parent && thumbnails.has(item.parent))),
    thumbnails,
    peripheral, compact,
  };
}
