import { contours, incoming, type Knot, type PathContent } from "../path";
import type { Point } from "../scene";
import { child, num } from "./xml";
import { property } from "./write-paint";

const units = 1_000_000;
const delta = (a: Point, b: Point, scale = 1) => ({ x: (a.x - b.x) * scale, y: (a.y - b.y) * scale });

// DrawingML controls are absolute. The editor stores a tangent relative to
// each knot, including a separate incoming vector for asymmetric curves.
export function readCurve(path: Element, flipH = false, flipV = false,
  guides?: { w: number; h: number; resolve: (key: string) => number }): PathContent | undefined {
  const width = num(path, "w", guides?.w), height = num(path, "h", guides?.h);
  const coordinate = (node: Element, key: string) => {
    const value = node.getAttribute(key);
    return value ? (guides ? guides.resolve(value) : Number(value)) : NaN;
  };
  return traceCurve(segments(Array.from(path.children, command => {
    const args = command.localName === "arcTo"
      ? ["wR","hR","stAng","swAng"].map(key => coordinate(command,key))
      : Array.from(command.children).flatMap(pt => [coordinate(pt,"x"), coordinate(pt,"y")]);
    return [command.localName, ...args];
  })), width, height, flipH, flipV);
}

type Command = [string, ...number[]];

// DrawingML uses the polar angle to a point on an ellipse. Convert to
// parametric angles before splitting the arc into cubic quarter turns.
export function* segments(commands: Command[]): Generator<Command> {
  let x = NaN, y = NaN;
  for (const command of commands) {
    if (command[0] !== "arcTo") {
      yield command;
      x = Number(command[command.length-2]);
      y = Number(command[command.length-1]);
      continue;
    }
    const [,rx,ry,start,sweep] = command;
    if (![rx,ry,start,sweep].every(Number.isFinite) || rx < 0 || ry < 0) {
      yield ["invalid"];
      return;
    }
    if (!rx || !ry || !sweep) continue;
    const turn = Math.PI * 2;
    const angle = (a: number) => Math.atan2(rx*Math.sin(a), ry*Math.cos(a));
    const from = start * turn / 21600000;
    const span = Math.max(-1, Math.min(1, sweep / 21600000)) * turn;
    let t = angle(from);
    const diff = angle(from + span) - t;
    const total = diff + turn * Math.round((span - diff) / turn);
    const count = Math.ceil(Math.abs(total) / (Math.PI/2));
    const step = total / count, k = 4/3 * Math.tan(step/4);
    for (let i = 0; i < count; i++) {
      const next = t + step;
      const ex = x + rx*(Math.cos(next)-Math.cos(t));
      const ey = y + ry*(Math.sin(next)-Math.sin(t));
      yield ["cubicBezTo", x-k*rx*Math.sin(t), y+k*ry*Math.cos(t),
        ex+k*rx*Math.sin(next), ey-k*ry*Math.cos(next), ex, ey];
      x = ex; y = ey; t = next;
    }
  }
}

function coincidentEnds(nodes: Knot[]) {
  const last = nodes[nodes.length-1];
  return nodes.length > 3 && Math.hypot(nodes[0].x-last.x, nodes[0].y-last.y) < 1e-8;
}

export function traceCurve(commands: Iterable<Command>, width: number, height: number, flipH: boolean, flipV: boolean): PathContent | undefined {
  if (width <= 0 || height <= 0) return;
  const parts: Knot[][] = [];
  const loops = new Set<Knot[]>();
  let nodes: Knot[] = [];
  for (const [kind, ...args] of commands) {
    if (kind === "moveTo") {
      nodes = [];
      parts.push(nodes);
    } else if (!nodes.length || loops.has(nodes)) return;
    if (kind === "close") {
      // Accent callouts start with a zero-length closed move before a line.
      if (nodes.length > 1) loops.add(nodes);
      continue;
    }
    const points = [];
    for (let i = 0; i < args.length; i += 2) {
      const x = args[i]/width, y = args[i+1]/height;
      points.push({ x: flipH ? 1 - x : x, y: flipV ? 1 - y : y });
    }
    const end = points[points.length - 1];
    if (!end || points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return;
    const start = nodes[nodes.length - 1];
    if (kind === "moveTo") nodes.push(parts.length > 1 ? { ...end, move: true } : end);
    else if (kind === "lnTo") nodes.push({ ...end, straight: true });
    else if ((kind === "cubicBezTo" && points.length === 3) || (kind === "quadBezTo" && points.length === 2)) {
      const scale = kind === "quadBezTo" ? 2 / 3 : 1;
      start.handle = delta(points[0], start, scale);
      nodes.push({ ...end, incoming: delta(points[points.length - 2], end, scale) });
    } else return;
  }
  const closed = parts.every(part => loops.has(part) || coincidentEnds(part));
  for (const part of parts) {
    const first = part[0];
    if (closed) {
      const last = coincidentEnds(part) ? part.pop() : undefined;
      if (last?.incoming) first.incoming = last.incoming;
      else first.straight = true;
    } else if (loops.has(part) && !coincidentEnds(part)) {
      // Mixed paths use explicit closing edges so open strokes stay open.
      part.push({x:first.x, y:first.y, straight:true});
    }
  }
  nodes = parts.flat();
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
  const { closed } = content;
  for (const nodes of contours(content.nodes)) {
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
}
