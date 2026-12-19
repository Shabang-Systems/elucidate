import { percentage } from "./xml";
import { motionOffset, motionProgress, motionPath, saveMotion, type Motion, type MotionKnot } from "../cels/motion";
import type { Box, Point } from "../scene";

const difference = (a: Point, b: Point, factor = 1) => ({ x: (a.x-b.x)*factor, y: (a.y-b.y)*factor });

export function motionLine(start: Point, end: Point): MotionKnot[] | undefined {
  if (![start.x, start.y, end.x, end.y].every(Number.isFinite)) return;
  return [
    { ...start, handle: difference(end, start, 1/3) },
    { ...end, incoming: difference(start, end, 1/3), straight: true },
  ];
}

export function motionPoint(point: Element, size: Pick<Box, "width" | "height">, origin: Point) {
  return {
    x: origin.x + percentage(point, "x", NaN) * size.width,
    y: origin.y + percentage(point, "y", NaN) * size.height,
  };
}

// DrawingML uses fractions of slide width and height. Lowercase commands
// take offsets from the current knot, including both control points of c.
export function readMotionPath(path: string, size: Pick<Box, "width" | "height">) {
  const tokens = path.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[^\s,]/g) ?? [];
  const nodes: MotionKnot[] = [];
  let repeat = "", stationary = false;
  for (let i = 0; i < tokens.length;) {
    const command = Number.isFinite(Number(tokens[i])) ? repeat : tokens[i++];
    const op = command.toUpperCase();
    repeat = op === "M" ? (command === "M" ? "L" : "l") : op === "Z" ? "" : command;
    if (op === "E") break;
    const start = nodes[nodes.length - 1];
    if ((!start && op !== "M") || (start && op === "M") || !["M","L","C","Z"].includes(op)) return;
    const relative = command !== op && start;
    const point = () => ({
      x: Number(tokens[i++]) * size.width + (relative ? relative.x : 0),
      y: Number(tokens[i++]) * size.height + (relative ? relative.y : 0),
    });
    const controls = op === "C" ? [point(), point()] : [];
    const end = op === "Z" ? { x: nodes[0].x, y: nodes[0].y } : point();
    if ([...controls, end].some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return;
    if (!start) nodes.push({ ...end, incoming: { x: 0, y: 0 } });
    // A loop can finish where it started. Only discard it if neither
    // control point leaves the knot, so no zero-length pace table is needed.
    else if (end.x === start.x && end.y === start.y &&
        controls.every(p => p.x === start.x && p.y === start.y)) {
      if (op !== "Z") stationary = true;
    } else if (controls.length) {
      start.handle = difference(controls[0], start);
      nodes.push({ ...end, incoming: difference(controls[1], end), independent: true });
    } else {
      const line = motionLine(start, end);
      if (line) nodes.splice(-1, 1, ...line);
    }
  }
  if (nodes.length >= 2) return nodes;
  return stationary ? motionLine(nodes[0], nodes[0]) : undefined;
}

// PowerPoint paces a cubic in normalized slide space. Store the distance
// samples separately so each authored segment still has only two anchors.
export function motionTravel(nodes: MotionKnot[], size: Pick<Box, "width" | "height">, previous: Point) {
  const distances = [0], samples: number[][] = [];
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i-1], b = nodes[i];
    const count = b.straight ? 1 : 48;
    const lengths = [0];
    let last: Point = a;
    for (let j = 1; j <= count; j++) {
      const t = j/count, u = 1-t;
      const axis = (k: keyof Point) => a[k]*u*u*(1+2*t) + b[k]*t*t*(1+2*u) +
        3*t*u*(u*a.handle![k] + t*b.incoming![k]);
      const p = { x: axis("x"), y: axis("y") };
      lengths.push(lengths[j-1] + Math.hypot((p.x-last.x)/size.width, (p.y-last.y)/size.height));
      last = p;
    }
    const length = lengths[count];
    // A stationary target still owns a timed build. There is no distance to normalize.
    if (length === 0 && nodes.length === 2 && b.straight) return saveMotion(nodes, [0, 1], previous);
    if (!length || !Number.isFinite(length)) return;
    distances.push(distances[i-1] + length);
    samples.push(lengths.map(n => n/length));
  }
  const times = distances.map(n => n / distances[distances.length-1]);
  const motion = saveMotion(nodes, times, previous);
  samples.forEach((pace, i) => { if (pace.length > 2) motion.nodes[i].pace = pace; });
  return motion;
}

// Carry the sampled offset into the next command, even when a repeat
// ends on a bend or the path starts away from the previous position.
export function motionRest(start: Point, end: Point, motion: Motion | undefined, progress: number) {
  if (progress === 1) return end;
  const p = motionProgress(motion, progress);
  return {
    x: start.x + (end.x - start.x) * p + (motion ? motionOffset(motion, p, "x") : 0),
    y: start.y + (end.y - start.y) * p + (motion ? motionOffset(motion, p, "y") : 0),
  };
}

// PPTX retains the original shape origin through successive click effects.
export function writeMotionPath(start: Point, end: Point, size: Pick<Box, "width" | "height">, motion?: Motion) {
  const { nodes } = motionPath(start, end, motion);
  const point = (p: Point, h?: Point) => [
    +((p.x + (h?.x ?? 0)) / size.width).toFixed(10),
    +((p.y + (h?.y ?? 0)) / size.height).toFixed(10),
  ].join(" ");
  const commands = ["M", point(nodes[0])];
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i-1], b = nodes[i];
    const straight = (["x", "y"] as const).every(k =>
      Math.abs(3*a.handle[k] - (b[k]-a[k])) < 1e-7 && Math.abs(3*b.incoming[k] + (b[k]-a[k])) < 1e-7);
    if (straight) commands.push("L", point(b));
    else commands.push("C", point(a, a.handle), point(b, b.incoming), point(b));
  }
  return [...commands, "E"].join(" ");
}
