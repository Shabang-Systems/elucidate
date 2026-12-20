import type { Knot } from "../path";
import type { Change } from "../animation";
import type { Box, Point } from "../scene";
import { incoming } from "../path";

export type MotionKnot = Knot & { independent?: boolean };
type Waypoint = Point & { move?: boolean; pace?: number[]; independent?: boolean; at: number; handle: Point; incoming: Point };
export type Motion = Point | { nodes: Waypoint[] };

// A repeat can stop anywhere on the curve. Hit testing and Bend both
// need the center at the end of one complete forward pass.
export function motionDestination(before: Box, after: Box, slide?: Point, patch?: Change) {
  if (!patch?.timing || (!patch.timing.autoReverse && Number.isInteger(patch.timing.cycles ?? 1))) {
    return { x: after.x + after.width/2, y: after.y + after.height/2 };
  }
  const x = typeof patch.x === "number" ? (slide?.x ?? 0) + patch.x : before.x;
  const y = typeof patch.y === "number" ? (slide?.y ?? 0) + patch.y : before.y;
  return {
    x: x + (typeof patch.width === "number" ? patch.width : before.width)/2,
    y: y + (typeof patch.height === "number" ? patch.height : before.height)/2,
  };
}

// Store deviations from straight travel. Moving either endpoint then keeps
// each waypoint attached to the same fraction of the journey.
export function motionPath(start: Point, end: Point, motion?: Motion) {
  const dx = end.x - start.x, dy = end.y - start.y;
  const offset = (p: Point, t: number) => ({ x: p.x + dx * t, y: p.y + dy * t });
  const zero = { x: 0, y: 0 };
  if (motion && "nodes" in motion) {
    const times = motion.nodes.map(n => n.at);
    const nodes = motion.nodes.map((n, i) => ({
      ...(n.move && { move: true }),
      independent: n.independent,
      x: start.x + dx * n.at + n.x, y: start.y + dy * n.at + n.y,
      handle: offset(n.handle, ((times[i+1] ?? 1) - n.at) / 3),
      incoming: offset(n.incoming, ((times[i-1] ?? 0) - n.at) / 3),
    }));
    return { nodes, times };
  }
  // Elevate the original quadratic to an identical cubic.
  const control = { x: (motion?.x ?? 0) * 2/3, y: (motion?.y ?? 0) * 2/3 };
  return { nodes: [
    { ...start, incoming: zero, handle: offset(control, 1/3) },
    { ...end, incoming: offset(control, -1/3), handle: zero },
  ], times: [0, 1] };
}

export function saveMotion(knots: MotionKnot[], times: number[], start: Point = knots[0]): { nodes: Waypoint[] } {
  const end = knots[knots.length - 1];
  const dx = end.x - start.x, dy = end.y - start.y;
  const relative = (p: Point | undefined, t: number) => ({ x: (p?.x ?? 0) - dx*t, y: (p?.y ?? 0) - dy*t });
  return { nodes: knots.map((node, i) => ({
    ...(node.move && { move: true }),
    ...(node.independent && { independent: true }),
    at: times[i], x: node.x - start.x - dx*times[i], y: node.y - start.y - dy*times[i],
    handle: relative(node.handle, ((times[i+1] ?? 1) - times[i])/3),
    incoming: relative(incoming(node), ((times[i-1] ?? 0) - times[i])/3),
  })) };
}

export function motionProgress(motion: Motion | undefined, p: number) {
  if (!motion || !("nodes" in motion) || p <= 0 || p >= 1) return p;
  const i = motion.nodes.findIndex(n => n.at >= p);
  // A repeat restarts on its boundary, even after conversion to seconds.
  if (motion.nodes[i+1]?.move && motion.nodes[i].at-p < 1e-12) return motion.nodes[i].at;
  const a = motion.nodes[i-1], pace = a?.pace;
  if (!pace || pace.length < 2) return p;
  const span = motion.nodes[i].at - a.at;
  const local = (p - a.at) / span;
  // Split paths can have dense pace tables near slow starts and stops.
  let j = 0, end = pace.length;
  while (j < end) {
    const middle = (j + end) >>> 1;
    if (pace[middle] < local) j = middle + 1;
    else end = middle;
  }
  if (!j || j === pace.length) return p;
  const t = (local - pace[j-1]) / (pace[j] - pace[j-1]);
  return a.at + span * (j-1+t) / (pace.length-1);
}

export function motionOffset(motion: Motion, p: number, axis: keyof Point) {
  if (!("nodes" in motion)) return 2 * p * (1 - p) * motion[axis];
  const nodes = motion.nodes;
  if (p >= 1) return nodes[nodes.length - 1][axis];
  let i = 1;
  while (i < nodes.length - 1 && nodes[i].at <= p) i++;
  const a = nodes[i-1], b = nodes[i];
  const t = (p - a.at) / (b.at - a.at), u = 1 - t;
  return a[axis] * u*u*(1+2*t) + b[axis] * t*t*(1+2*u)
    + 3*u*t*(u*a.handle[axis] + t*b.incoming[axis]);
}

// A jump has two positions at one time. Keep the incoming tangent on
// departure and the outgoing tangent on landing, including when rejoined.
export function moveWaypoint(nodes: MotionKnot[], times: number[], index: number,
  point: Point, { separate, radius, drop }: { separate: boolean; radius: number; drop: boolean }) {
  const next = nodes.slice(), clock = times.slice();
  const saved = nodes[index];
  const partner = saved.move ? index - 1 : nodes[index + 1]?.move ? index + 1 : index;
  const other = nodes[partner];
  const distance = Math.hypot(point.x - other.x, point.y - other.y);
  if (partner !== index && distance <= radius) {
    const first = Math.min(index, partner);
    const last = first + 1;
    // Keep the captured dot mounted until release, even at the final waypoint.
    if (!drop) {
      next[index] = { ...saved, x: other.x, y: other.y };
      return { nodes: next, times: clock };
    }
    next.splice(first, 2, { x: other.x, y: other.y, incoming: incoming(nodes[first]),
      handle: nodes[last].handle, independent: true });
    clock.splice(last, 1);
  } else if (partner === index && separate && distance > radius) {
    next[index] = { ...saved, incoming: incoming(saved), handle: undefined };
    next.splice(index + 1, 0, { ...point, handle: saved.handle, incoming: { x: 0, y: 0 }, move: true });
    clock.splice(index + 1, 0, times[index]);
  } else next[index] = { ...saved, x: point.x, y: point.y };
  return { nodes: next, times: clock };
}
