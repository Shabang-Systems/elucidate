import type { Box } from "./scene";

export type Member = Box & { rotation?: number; content?: { kind: string } };

export function groupBounds(items: Iterable<Member | undefined>) {
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
  for (const item of items) {
    if (!item) continue;
    const angle = (item.content?.kind === "circle" ? 0 : item.rotation ?? 0) * Math.PI / 180;
    const sin = Math.abs(Math.sin(angle)), cos = Math.abs(Math.cos(angle));
    const w = cos * item.width + sin * item.height, h = sin * item.width + cos * item.height;
    x = Math.min(x, item.x + (item.width - w) / 2);
    y = Math.min(y, item.y + (item.height - h) / 2);
    right = Math.max(right, item.x + (item.width + w) / 2);
    bottom = Math.max(bottom, item.y + (item.height + h) / 2);
  }
  if (Number.isFinite(x)) return { x, y, width: right - x, height: bottom - y };
}

// The input is ordered by ID so equal-area members use the same reference as Rust.
export function rotationPivot(items: Member[]) {
  const anchor = items.reduce((a, b) => a.width * a.height > b.width * b.height ? a : b);
  const cx = anchor.x + anchor.width / 2, cy = anchor.y + anchor.height / 2;
  if (anchor.content?.kind === "circle" && items.every(o =>
    Math.hypot(o.x + o.width / 2 - cx, o.y + o.height / 2 - cy) <= anchor.width / 2 + 1e-8)) {
    return { x: cx, y: cy };
  }
  const angle = (anchor.rotation ?? 0) * Math.PI / 180;
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const bounds = groupBounds(items.map(o => {
    const x = o.x + o.width / 2 - cx, y = o.y + o.height / 2 - cy;
    return { ...o, x: x * cos + y * sin - o.width / 2, y: y * cos - x * sin - o.height / 2,
      rotation: (o.rotation ?? 0) - (anchor.rotation ?? 0) };
  }))!;
  const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
  return { x: cx + x * cos - y * sin, y: cy + x * sin + y * cos };
}
