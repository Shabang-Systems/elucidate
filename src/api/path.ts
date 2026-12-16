import type { Box, Point } from "./scene";

export type DrawingTool = "line" | "sketch" | "pen";
export type Knot = Point & { handle?: Point };
export type PathContent = { kind: "path"; tool: DrawingTool; nodes: Knot[]; closed: boolean };

export function lineTip(start: Point, end: Point, constrain: boolean) {
  if (!constrain) return end;
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const angle = Math.round(Math.atan2(end.y - start.y, end.x - start.x) * 4 / Math.PI) * Math.PI / 4;
  return { x: start.x + length * Math.cos(angle), y: start.y + length * Math.sin(angle) };
}

export function smoothSketch(points: Point[]): Knot[] {
  return points.map((point, i) => {
    const prev = points[i - 1], next = points[i + 1];
    if (!prev || !next) return point;
    return { ...point, handle: { x: (next.x - prev.x) / 6, y: (next.y - prev.y) / 6 } };
  });
}

export function pathData(nodes: Knot[], closed: boolean, width = 1, height = 1) {
  if (!nodes.length) return "";
  const point = (node: Knot, sign = 0) =>
    `${(node.x + sign * (node.handle?.x ?? 0)) * width} ${(node.y + sign * (node.handle?.y ?? 0)) * height}`;
  let d = `M${point(nodes[0])}`;
  for (let i = 1; i < nodes.length + Number(closed); i++) {
    const a = nodes[i - 1], b = nodes[i % nodes.length];
    d += a.handle || b.handle ? `C${point(a, 1)} ${point(b, -1)} ${point(b)}` : `L${point(b)}`;
  }
  return closed ? d + "Z" : d;
}

// Include the extrema of each cubic, even when they fall between anchors.
function extent(nodes: Knot[], closed: boolean, axis: keyof Point) {
  let min = Infinity, max = -Infinity;
  for (const [i, from] of nodes.entries()) {
    const to = nodes[i + 1] ?? (closed ? nodes[0] : null);
    const p = from[axis];
    min = Math.min(min, p);
    max = Math.max(max, p);
    if (!to || (!from.handle && !to.handle)) continue;
    const q = p + (from.handle?.[axis] ?? 0);
    const s = to[axis], r = s - (to.handle?.[axis] ?? 0);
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

export function fitPath(tool: DrawingTool, points: Knot[], closed: boolean): Box & { content: PathContent } {
  const { start: x, size: width } = extent(points, closed, "x");
  const { start: y, size: height } = extent(points, closed, "y");
  const nodes = points.map(p => ({
    x: (p.x - x) / width, y: (p.y - y) / height,
    handle: p.handle && { x: p.handle.x / width, y: p.handle.y / height },
  }));
  return { x, y, width, height, content: { kind: "path", tool, nodes, closed } };
}
