import type { GroupResize, SelectionTransform } from "./group-resize";
import type { Box, Content, Point, SceneEdit } from "./scene";

export const directions = {
  nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0],
  se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0],
} as const;
export type Handle = keyof typeof directions;
const full = Object.keys(directions) as Handle[];
export const handles: Record<Content["kind"], Handle[]> = {
  image: full, html: full, svg: full, math: full, frame: full, circle: full, path: full, rectangle: full, text: full,
};

export type Selection = { ids: string[]; editing: string | null; draftSize?: [number, number] };
export type ResizeEdit = { type: "resizeObject"; id: string; handle: Handle; delta: Point; fit?: [boolean, boolean] };
export type ResizePreview = { edit: GroupResize | SelectionTransform; id?: never } | { id: string; box: Box; content: Content; flip?: [boolean, boolean]; edit: ResizeEdit | Extract<SceneEdit, { type: "setPath" }> };

export function breadcrumbGrab(box: Box & { rotation?: number }, cursor: Point): Point {
  const angle = (box.rotation ?? 0) * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const w = box.width / 2, h = box.height / 2;
  const dx = cursor.x - box.x - w, dy = cursor.y - box.y - h;
  const x = Math.min(w, Math.max(-w, dx * cos + dy * sin));
  const y = Math.min(h, Math.max(-h, dy * cos - dx * sin));
  return { x: box.x + w + x * cos - y * sin, y: box.y + h + x * sin + y * cos };
}

// Project both the object and its grab point so frame hit tests follow the constrained drag.
export function dragPoint(start: Point, movement: Point, constrain: boolean): Point {
  const horizontal = Math.abs(movement.x) >= Math.abs(movement.y);
  return {
    x: constrain && !horizontal ? start.x : start.x + movement.x,
    y: constrain && horizontal ? start.y : start.y + movement.y,
  };
}

// The same calculation runs for the live preview and optimistic commit.
// Rust applies the handle delta to its own parent-relative bounds.
export function resizeGeometry(box: Box, kind: Content["kind"], handle: Handle, delta: Point) {
  const [hx, hy] = directions[handle];
  const dx = hx * delta.x, dy = hy * delta.y;
  const diameter = box.width + (dx + dy) / (Math.abs(hx) + Math.abs(hy));
  const w = kind === "circle" ? diameter : box.width + dx;
  const h = kind === "circle" ? diameter : box.height + dy;
  const flip: [boolean, boolean] = [!!hx && w < 0, !!hy && h < 0];
  const edges = [flip[0] ? -hx : hx, flip[1] ? -hy : hy] as const;
  const width = Math.max(1, Math.abs(w)), height = Math.max(1, Math.abs(h));
  return { flip, edges, box: {
    x: box.x + (box.width * (1 - hx) - width * (1 - edges[0])) / 2,
    y: box.y + (box.height * (1 - hy) - height * (1 - edges[1])) / 2,
    width, height,
  } };
}

export function reflectedContent(content: Content, [x, y]: [boolean, boolean]): Content {
  if (!x && !y) return content;
  if (content.kind === "image") {
    const [horizontal, vertical] = content.mirror ?? [false, false];
    return { ...content, mirror: [horizontal !== x, vertical !== y] };
  }
  if (content.kind === "path") return { ...content, nodes: content.nodes.map(node => ({
    ...node,
    x: x ? 1 - node.x : node.x, y: y ? 1 - node.y : node.y,
    incoming: node.incoming && { x: x ? -node.incoming.x : node.incoming.x, y: y ? -node.incoming.y : node.incoming.y },
    handle: node.handle && { x: x ? -node.handle.x : node.handle.x, y: y ? -node.handle.y : node.handle.y },
  })) };
  if (content.kind === "circle" && content.arc) {
    const arc = content.arc;
    const start = x ? 180 - arc.start : arc.start;
    return { ...content, arc: { ...arc, start: ((y ? -start : start) + 360) % 360, sweep: x !== y ? -arc.sweep : arc.sweep } };
  }
  return content;
}

// Test the visible shape in world space. Slides have no object content.
export function marqueeIds(items: Iterable<Box & { id: string; content?: Content; show?: boolean }>, area: Box) {
  const ids: string[] = [];
  const right = area.x + area.width;
  const bottom = area.y + area.height;
  for (const { id, content, show, x, y, width, height } of items) {
    if (show === false || !content || x > right || y > bottom || x + width < area.x || y + height < area.y) continue;
    if (content.kind === "frame" && (x < area.x || y < area.y || x + width > right || y + height > bottom)) continue;
    if (content.kind === "circle") {
      const radius = width / 2;
      const dx = Math.max(area.x - x - radius, x + radius - right, 0);
      const dy = Math.max(area.y - y - radius, y + radius - bottom, 0);
      if (dx * dx + dy * dy > radius * radius) continue;
    }
    ids.push(id);
  }
  return ids;
}
