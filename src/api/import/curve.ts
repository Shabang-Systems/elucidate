import { incoming, type Knot, type PathContent } from "../path";
import type { Point } from "../scene";
import { child, num } from "./xml";
import { property } from "./write-paint";

const units = 1_000_000;
const delta = (a: Point, b: Point, scale = 1) => ({ x: (a.x - b.x) * scale, y: (a.y - b.y) * scale });

// DrawingML controls are absolute. The editor stores a tangent relative to
// each knot, including a separate incoming vector for asymmetric curves.
export function readCurve(path: Element, flipH = false, flipV = false): PathContent | undefined {
  const width = num(path, "w"), height = num(path, "h");
  if (width <= 0 || height <= 0) return;
  const nodes: Knot[] = [];
  let closed = false;
  for (const command of path.children) {
    if (closed) return;
    const kind = command.localName;
    if (kind === "close") {
      closed = true;
      continue;
    }
    const points = Array.from(command.children, point => {
      const x = num(point, "x", NaN) / width, y = num(point, "y", NaN) / height;
      return { x: flipH ? 1 - x : x, y: flipV ? 1 - y : y };
    });
    const end = points[points.length - 1];
    if (!end || points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y)) ||
        end.x < 0 || end.x > 1 || end.y < 0 || end.y > 1) return;
    const start = nodes[nodes.length - 1];
    if (!start && kind === "moveTo") nodes.push(end);
    else if (!start) return;
    else if (kind === "lnTo") nodes.push({ ...end, straight: true });
    else if ((kind === "cubicBezTo" && points.length === 3) || (kind === "quadBezTo" && points.length === 2)) {
      const scale = kind === "quadBezTo" ? 2 / 3 : 1;
      start.handle = delta(points[0], start, scale);
      nodes.push({ ...end, incoming: delta(points[points.length - 2], end, scale) });
    } else return;
  }
  if (closed && nodes.length) {
    const first = nodes[0], last = nodes[nodes.length - 1];
    if (first.x === last.x && first.y === last.y && nodes.length > 3) {
      if (last.incoming) first.incoming = last.incoming;
      else first.straight = true;
      nodes.pop();
    } else first.straight = true;
  }
  if (nodes.length < (closed ? 3 : 2)) return;
  return { kind: "path", tool: "pen", nodes, closed };
}

export function writeCurve(props: Element, content: PathContent) {
  // Imported knots already include any reflection in the source shape.
  const transform = child(props, "xfrm");
  transform?.removeAttribute("flipH");
  transform?.removeAttribute("flipV");
  child(props, "prstGeom")?.remove();
  child(props, "custGeom")?.remove();
  const geom = property(props, "custGeom", ["xfrm"]);
  const path = property(property(geom, "pathLst", []), "path", []);
  path.setAttribute("w", String(units));
  path.setAttribute("h", String(units));
  if (!content.closed) path.setAttribute("fill", "none");
  const append = (parent: Element, tag: string) => {
    const el = parent.ownerDocument.createElementNS(path.namespaceURI, "a:" + tag);
    parent.append(el);
    return el;
  };
  const point = (command: Element, node: Point, offset?: Point) => {
    const pt = append(command, "pt");
    for (const axis of ["x", "y"] as const)
      pt.setAttribute(axis, String(Math.round((node[axis] + (offset?.[axis] ?? 0)) * units)));
  };
  const { nodes, closed } = content;
  point(append(path, "moveTo"), nodes[0]);
  for (let i = 1; i < nodes.length + Number(closed); i++) {
    const a = nodes[i-1], b = nodes[i % nodes.length];
    const control = incoming(b);
    if (!b.straight && (a.handle || control)) {
      const command = append(path, "cubicBezTo");
      point(command, a, a.handle);
      point(command, b, control);
      point(command, b);
    } else if (i < nodes.length) point(append(path, "lnTo"), b);
  }
  if (closed) append(path, "close");
}
