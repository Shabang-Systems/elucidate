import type { Box, Point } from "./scene";

export type DrawingTool = "line" | "sketch" | "pen";
// A straight incoming segment ignores the two adjacent tangents.
export type Knot = Point & { move?: boolean; handle?: Point; incoming?: Point; straight?: boolean };
export type PathContent = { kind: "path"; tool: DrawingTool; nodes: Knot[]; closed: boolean };

export function lineTip(start: Point, end: Point, constrain: boolean) {
  if (!constrain) return end;
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const angle = Math.round(Math.atan2(end.y - start.y, end.x - start.x) * 4 / Math.PI) * Math.PI / 4;
  return { x: start.x + length * Math.cos(angle), y: start.y + length * Math.sin(angle) };
}

// An omitted incoming handle is the reflection of the outgoing handle.
export function incoming(node: Knot) {
  if (node.incoming) return node.incoming.x || node.incoming.y ? node.incoming : undefined;
  return node.handle && { x: -node.handle.x, y: -node.handle.y };
}

// Anchors are positions. Tangents are vectors, so translation must skip them.
export function transformKnot(knot: Knot, matrix: DOMMatrixReadOnly) {
  const { x, y } = matrix.transformPoint(knot);
  knot.x = x;
  knot.y = y;
  for (const handle of [knot.handle, knot.incoming]) {
    if (!handle) continue;
    const delta = matrix.transformPoint({ ...handle, w: 0 });
    handle.x = delta.x;
    handle.y = delta.y;
  }
}

export function worldKnots(path: PathContent, box: Box): Knot[] {
  return path.nodes.map(({ x, y, handle, incoming, straight, move }) => ({
    ...(move && {move}),
    x: box.x + x * box.width, y: box.y + y * box.height, straight,
    handle: handle && { x: handle.x * box.width, y: handle.y * box.height },
    incoming: incoming && { x: incoming.x * box.width, y: incoming.y * box.height },
  }));
}

export function reverseKnots(nodes: Knot[]) {
  return nodes.map((node, i) => ({
    x: node.x, y: node.y, straight: nodes[i + 1]?.move ? undefined : nodes[i + 1]?.straight,
    ...(nodes[i+1]?.move && {move:true}),
    handle: incoming(node),
    incoming: node.incoming ? node.handle ?? { x: 0, y: 0 } : undefined,
  })).reverse();
}

export function smoothSketch(points: Point[]): Knot[] {
  return points.map((point, i) => {
    const prev = points[i - 1], next = points[i + 1];
    if (!prev || !next) return point;
    return { ...point, handle: { x: (next.x - prev.x) / 6, y: (next.y - prev.y) / 6 } };
  });
}

// A move starts another contour without drawing a bridge. Closed contours
// return to their own start, including when editing the closing segment.
export function contours(nodes: Knot[]) {
  const paths: Knot[][] = [];
  let start = 0;
  for (let i = 1; i < nodes.length; i++) {
    if (!nodes[i].move) continue;
    paths.push(nodes.slice(start,i));
    start = i;
  }
  if (nodes.length) paths.push(start ? nodes.slice(start) : nodes);
  return paths;
}

export function nextKnot(nodes: Knot[], index: number, closed: boolean) {
  if (index + 1 < nodes.length && !nodes[index+1].move) return index+1;
  if (!closed) return -1;
  while (index > 0 && !nodes[index].move) index--;
  return index;
}

// Four cubic quarters are the usual editable representation of an ellipse.
// Only use the native primitive while every anchor and tangent agrees.
export function pathEllipse(nodes: Knot[], width = 1, height = 1) {
  if (nodes.length !== 4) return;
  const cx = (nodes[0].x + nodes[2].x) / 2, cy = (nodes[0].y + nodes[2].y) / 2;
  const rx = Math.max(Math.abs(nodes[0].x - cx), Math.abs(nodes[1].x - cx));
  const ry = Math.max(Math.abs(nodes[0].y - cy), Math.abs(nodes[1].y - cy));
  if (!(rx > 0 && ry > 0)) return;
  const quarter = 4 * (Math.SQRT2 - 1) / 3;
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const points = nodes.map(n => ({ x: (n.x - cx) / rx, y: (n.y - cy) / ry }));
  for (const [i, node] of nodes.entries()) {
    const back = incoming(node);
    if (node.move || node.straight || !node.handle || !back) return;
    const { x, y } = points[i], next = points[(i + 1) % 4], opposite = points[(i + 2) % 4];
    // Adjacent radii must be perpendicular, opposite radii must cancel.
    const onAxis = near(Math.abs(x), 1) && near(y, 0) || near(x, 0) && near(Math.abs(y), 1);
    if (!onAxis || !near(opposite.x, -x) || !near(opposite.y, -y) || !near(x * next.x + y * next.y, 0)) return;
    const dx = quarter * next.x, dy = quarter * next.y;
    if (!near(node.handle.x / rx, dx) || !near(node.handle.y / ry, dy) ||
        !near(back.x / rx, -dx) || !near(back.y / ry, -dy)) return;
  }
  return { cx: cx * width, cy: cy * height, rx: rx * width, ry: ry * height };
}

export function pathData(nodes: Knot[], closed: boolean, width = 1, height = 1) {
  if (!nodes.length) return "";
  const point = (node: Knot, offset?: Point) =>
    `${(node.x + (offset?.x ?? 0)) * width} ${(node.y + (offset?.y ?? 0)) * height}`;
  let d = "";
  for (const path of contours(nodes)) {
    d += `M${point(path[0])}`;
    for (let i = 1; i < path.length + Number(closed); i++) {
      const a = path[i - 1], b = path[i % path.length];
      const control = incoming(b);
      if (!b.straight && (a.handle || control)) d += `C${point(a, a.handle)} ${point(b, control)} ${point(b)}`;
      // Z already draws a straight closing edge. An extra L adds a duplicate
      // anchor to every contour each time exported artwork is opened again.
      else if (i < path.length) d += `L${point(b)}`;
    }
    if (closed) d += "Z";
  }
  return d;
}

// Include the extrema of each cubic, even when they fall between anchors.
function extent(nodes: Knot[], closed: boolean, axis: keyof Point) {
  let min = Infinity, max = -Infinity;
  for (const [i, from] of nodes.entries()) {
    const to = nodes[nextKnot(nodes, i, closed)];
    const p = from[axis];
    min = Math.min(min, p);
    max = Math.max(max, p);
    if (!to || to.straight || (!from.handle && !incoming(to))) continue;
    const q = p + (from.handle?.[axis] ?? 0);
    const s = to[axis], r = s + (incoming(to)?.[axis] ?? 0);
    const a = s - 3 * r + 3 * q - p, b = 2 * (p - 2 * q + r), c = q - p;
    const discriminant = b * b - 4 * a * c;
    if (discriminant < 0) continue;
    const root = Math.sqrt(discriminant);
    const turns = Math.abs(a) < 1e-10 ? [-c / b] : [(-b + root) / (2 * a), (-b - root) / (2 * a)];
    for (const t of turns) {
      if (!(t > 0 && t < 1)) continue;
      const value = p + t * (3 * c + t * (1.5 * b + t * a));
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  const size = Math.max(1, max - min);
  return { start: min - (size - (max - min)) / 2, size };
}

export function pathBounds(points: Knot[], closed: boolean): Box {
  const { start: x, size: width } = extent(points, closed, "x");
  const { start: y, size: height } = extent(points, closed, "y");
  return { x, y, width, height };
}

export function fitPath(tool: DrawingTool, points: Knot[], closed: boolean): Box & { content: PathContent } {
  const { x, y, width, height } = pathBounds(points, closed);
  const nodes = points.map(p => ({
    ...p,
    x: (p.x - x) / width, y: (p.y - y) / height,
    incoming: p.incoming && { x: p.incoming.x / width, y: p.incoming.y / height },
    handle: p.handle && { x: p.handle.x / width, y: p.handle.y / height },
  }));
  return { x, y, width, height, content: { kind: "path", tool, nodes, closed } };
}
