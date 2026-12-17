import { OPS } from "../../../vendor/pdfjs/pdf.min.mjs";
import { clipPolygon } from "./pdf-clip";
import { fitPath, type Knot } from "../path";
import { defaultPath, transparent } from "../style";
import type { Artwork, Graphics } from "./pdf";

type Subpath = { nodes: Knot[]; closed: boolean; rectangle?: "aligned" | "rotated" };

// PDF paths can accumulate over several operator batches before a single paint.
export function appendPath(paths: Subpath[], transform: DOMMatrix, ops: number[], coords: number[]) {
  let cursor = 0;
  const read = () => ({ x: coords[cursor++], y: coords[cursor++] });
  const project = ({ x, y }: Knot) => {
    const p = transform.transformPoint({ x, y });
    return { x: p.x, y: p.y };
  };
  for (const op of ops) {
    const path = paths[paths.length - 1];
    if (op === OPS.rectangle) {
      const { x, y } = read(),
        { x: w, y: h } = read();
      const corners = [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
      const aligned = (!transform.b && !transform.c) || (!transform.a && !transform.d);
      paths.push({
        rectangle: w && h ? (aligned ? "aligned" : "rotated") : undefined,
        nodes: (w && h ? corners : [corners[0], corners[2]]).map(project),
        closed: !!(w && h),
      });
    } else if (op === OPS.moveTo) paths.push({ nodes: [project(read())], closed: false });
    else if (op === OPS.closePath) {
      if (path) path.closed = true;
    } else if (op === OPS.lineTo) path.nodes.push({ ...project(read()), straight: true });
    else {
      const previous = path.nodes[path.nodes.length - 1];
      const first = op === OPS.curveTo2 ? previous : project(read());
      const second = project(read());
      const end = op === OPS.curveTo3 ? second : project(read());
      if (!previous.handle && !previous.incoming) previous.incoming = { x: 0, y: 0 };
      previous.handle = { x: first.x - previous.x, y: first.y - previous.y };
      path.nodes.push({ ...end, incoming: { x: second.x - end.x, y: second.y - end.y } });
    }
  }
}

export function paintPath(items: Artwork[], paths: Subpath[], state: Graphics, op: number) {
  const fill = op !== OPS.stroke && op !== OPS.closeStroke;
  const stroke = op !== OPS.fill && op !== OPS.eoFill;
  const t = state.transform;
  const scale = Math.sqrt(Math.abs(t.a * t.d - t.b * t.c));
  const style = {
    ...defaultPath,
    fill: fill ? state.fill : transparent,
    stroke: state.stroke,
    strokeWidth: stroke ? Math.min(100, (state.width || 1) * scale) : 0,
  };
  const opacity = fill ? state.alpha : state.strokeAlpha;
  if (fill && !stroke && state.clips) {
    for (const clip of state.clips) {
      paths = paths.map(part => {
        const nodes = clipPolygon(part.nodes, clip);
        return nodes === part.nodes ? part : { nodes, closed: true };
      });
    }
  }
  // Nonzero fills compute winding across the entire paint operation. Splitting
  // the contours paints over counters in outlined type when a PDF is edited.
  if (paths.length > 1 && (op === OPS.fill || op === OPS.fillStroke || op === OPS.closeFillStroke)) {
    const nodes: Knot[] = [];
    for (const part of paths) {
      if (part.nodes.length < 2) continue;
      for (const point of part.nodes) {
        nodes.push(nodes.length && point === part.nodes[0] ? { ...point, move: true } : point);
      }
    }
    paths = [{ nodes, closed: true }];
  }
  for (const { nodes, closed, rectangle } of paths) {
    if (nodes.length < 2) continue;
    const close = closed || fill || op === OPS.closeStroke;
    const line = nodes.length === 2 && !nodes[0].handle;
    const { content, ...box } = fitPath(line ? "line" : "pen", nodes, close && nodes.length > 2);
    for (const node of content.nodes) {
      node.x = Math.min(1, Math.max(0, node.x));
      node.y = Math.min(1, Math.max(0, node.y));
    }
    items.push({ ...box, style, opacity, content: rectangle === "aligned" ? { kind: "rectangle" } : content });
  }
}
