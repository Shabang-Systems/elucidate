import { splitAt } from "../bend";
import type { Change, Timing } from "../animation";
import type { Point } from "../scene";
import { motionPath, motionProgress, saveMotion, type Motion, type MotionKnot } from "./motion";
import { eased } from "./timing";

// A waypoint's parameter is geometric. Its clock includes both easing and
// the segment's optional constant-speed table. Invert that clock when we
// rebase the two halves onto their own zero-to-one intervals.
function travelTime(motion: Motion, timing: Timing, p: number) {
  if (p <= 0 || p >= 1) return p;
  // Read the original distance table in the forward direction. Only
  // the easing curve needs numerical inversion.
  if ("nodes" in motion) {
    const i = motion.nodes.findIndex(n => n.at >= p);
    const a = motion.nodes[i-1], b = motion.nodes[i];
    if (a.pace) {
      const pos = (p-a.at) / (b.at-a.at) * (a.pace.length-1);
      const k = Math.min(Math.floor(pos), a.pace.length-2);
      p = a.at + (b.at-a.at) * (a.pace[k] + (pos-k)*(a.pace[k+1]-a.pace[k]));
    }
  }
  if (timing.ease === "linear") return p;
  let low = 0, high = 1;
  for (let n = 0; n < 30; n++) {
    const mid = (low + high) / 2;
    if (eased(timing, mid) < p) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

function travelPart(points: MotionKnot[], times: number[], motion: Motion, timing: Timing, origin: Point) {
  if (points[0].move) points[0] = { ...points[0], move: false };
  const stamps = times.map(p => travelTime(motion, timing, p));
  const span = stamps[stamps.length-1] - stamps[0];
  const part = saveMotion(points, stamps.map(t => (t - stamps[0]) / span), origin);
  for (let i = 0; i+1 < points.length; i++) {
    const a = times[i], b = times[i+1];
    if (a === b) continue;
    const segment = "nodes" in motion && motion.nodes[motion.nodes.findIndex(n => n.at > a)-1];
    if (timing.ease === "linear" && !(segment && segment.pace)) continue;
    if (timing.ease === "linear" && segment && segment.at === a &&
        "nodes" in motion && motion.nodes.some(n => n.at === b)) {
      part.nodes[i].pace = segment.pace;
      continue;
    }
    const count = timing.ease === "linear" ? 512 : 2048;
    const pace = [0];
    for (let j = 1; j < count; j++) {
      const local = (travelTime(motion, timing, a + (b-a) * (j/count)) - stamps[i]) / (stamps[i+1] - stamps[i]);
      pace.push(Math.min(1, Math.max(pace[j-1], local)));
    }
    part.nodes[i].pace = [...pace, 1];
  }
  return part;
}

export function splitTravel(start: Point, change: Change, timing: Timing, seconds: number) {
  const { motion } = change;
  const x = change.x ?? start.x, y = change.y ?? start.y;
  if (Object.keys(change).some(key => !["motion", "timing", "x", "y"].includes(key)) ||
      Object.keys(timing).some(key => !["ease","curve","ramp","offset","duration","cycles","autoReverse"].includes(key))) return;
  const offset = timing.offset ?? 0, duration = timing.duration ?? .6;
  const cut = (seconds - offset) / duration;
  if (!(cut > 0 && cut < 1) || !motion || typeof x !== "number" || typeof y !== "number" ||
      timing.autoReverse || (timing.cycles ?? 1) !== 1 || timing.ease === "cut" || timing.ease === "spring" ||
      timing.curve?.some((v, i) => i % 2 && (v < 0 || v > 1))) return;
  const { nodes: knots, times } = motionPath(start, { x, y }, motion);
  const nodes: MotionKnot[] = knots;
  const at = motionProgress(motion, eased(timing, cut));
  if (!(at > 0 && at < 1)) return;
  const right = times.findIndex(t => t >= at);
  if (times[right] !== at) {
    const from = times[right-1];
    const split = splitAt(nodes, right-1, (at - from) / (times[right] - from));
    nodes.splice(right-1, 2, ...split.nodes.slice(right-1, right+2));
    times.splice(right, 0, at);
  }
  const middle = { x: nodes[right].x, y: nodes[right].y };
  const outgoing = nodes[right+1]?.move ? right+1 : right;
  return {
    first: { ...middle, motion: travelPart(nodes.slice(0, right+1), times.slice(0, right+1), motion, timing, start),
      timing: { ease: "linear", duration: seconds - offset, ...(offset && { offset }) } },
    second: { x, y, motion: travelPart(nodes.slice(outgoing), times.slice(outgoing), motion, timing, middle),
      timing: { ease: "linear", duration: duration - (seconds - offset) } },
  };
}
