import { splitAt } from "../bend";
import type { Change, Timing } from "../animation";
import type { Point } from "../scene";
import { motionPath, motionProgress, saveMotion, type Motion, type MotionKnot } from "./motion";
import { eased } from "./timing";

// A waypoint's parameter is geometric. Its clock includes both easing and
// the segment's optional constant-speed table. Invert that clock when we
// rebase the two halves onto their own zero-to-one intervals.
function travelTime(motion: Motion, timing: Timing, p: number): number {
  // Each unit of the unfolded path is one traversal. Invert only its
  // local clock, reflecting odd traversals of an auto-reversing path.
  if (Number.isInteger(p)) return p;
  const pass = Math.floor(p);
  if (timing.autoReverse && pass % 2) return pass+1 - travelTime(motion, timing, pass+1-p);
  if (pass) return pass + travelTime(motion, timing, p-pass);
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

function travelPart(points: MotionKnot[], times: number[], motion: Motion, timing: Timing, origin: Point, begin: number, finish: number) {
  if (points[0].move) points[0] = { ...points[0], move: false };
  const stamps = times.map(p => travelTime(motion, timing, p));
  // Preserve authored boundaries exactly. Inverting sampled easing can
  // otherwise put a repeat restart one display frame late.
  stamps[0] = begin;
  // Preserve identical times on both sides of an instantaneous jump.
  for (let i = stamps.length-1; i >= 0 && times[i] === times[times.length-1]; i--) stamps[i] = finish;
  const span = finish-begin;
  const part = saveMotion(points, stamps.map(t => (t - begin) / span), origin);
  const tables = new Map<string, number[]>();
  for (let i = 0; i+1 < points.length; i++) {
    const a = times[i], b = times[i+1];
    if (a === b) continue;
    const pass = Math.floor(a);
    const reverse = timing.autoReverse && pass % 2;
    const from = reverse ? pass+1-(a+b)/2 : (a+b)/2-pass;
    const segment = "nodes" in motion && motion.nodes[motion.nodes.findIndex(n => n.at > from)-1];
    if (timing.ease === "linear" && !(segment && segment.pace)) continue;
    if (timing.ease === "linear" && !reverse && segment && segment.at === a-pass &&
        "nodes" in motion && motion.nodes.some(n => n.at === b-pass)) {
      part.nodes[i].pace = segment.pace;
      continue;
    }
    // Complete traversals reuse the same sampled clock.
    const key = [reverse ? 1 : 0, a-pass, b-pass].join("/");
    const cached = tables.get(key);
    if (cached) {
      part.nodes[i].pace = cached;
      continue;
    }
    // A previous split may already have baked easing into the pace table.
    // Preserve its resolution when cutting that section again.
    const count = timing.ease === "linear" && (!segment || !segment.pace || segment.pace.length <= 513) ? 512 : 2048;
    const pace = [0];
    for (let j = 1; j < count; j++) {
      const local = (travelTime(motion, timing, a + (b-a) * (j/count)) - stamps[i]) / (stamps[i+1] - stamps[i]);
      pace.push(Math.min(1, Math.max(pace[j-1], local)));
    }
    pace.push(1);
    tables.set(key, pace);
    part.nodes[i].pace = pace;
  }
  return part;
}

// Cut at an existing knot or subdivide its cubic. At a restart the
// landing belongs to both adjoining poses, never the preceding endpoint.
function knotAt(nodes: MotionKnot[], times: number[], at: number) {
  let right = times.findIndex(t => t >= at - 1e-12);
  if (Math.abs(times[right]-at) <= 1e-12) {
    while (nodes[right+1]?.move) right++;
  } else {
    const from = times[right-1];
    const split = splitAt(nodes, right-1, (at - from) / (times[right] - from));
    nodes.splice(right-1, 2, ...split.nodes.slice(right-1, right+2));
    times.splice(right, 0, at);
  }
  return right;
}

function travelPosition(motion: Motion, timing: Timing, elapsed: number) {
  const boundary = Math.round(elapsed);
  if (Math.abs(elapsed-boundary) < 1e-12) return boundary;
  const pass = Math.floor(elapsed);
  const reverse = timing.autoReverse && pass % 2;
  const phase = reverse ? pass+1-elapsed : elapsed-pass;
  const progress = motionProgress(motion, eased(timing, phase));
  return reverse ? pass+1-progress : pass+progress;
}

export function splitTravel(start: Point, change: Change, timing: Timing, seconds: number) {
  const { motion } = change;
  const x = change.x ?? start.x, y = change.y ?? start.y;
  if (Object.keys(change).some(key => !["motion", "timing", "x", "y"].includes(key)) ||
      Object.keys(timing).some(key => !["ease","curve","ramp","rampRange","offset","duration","cycles","autoReverse"].includes(key))) return;
  const offset = timing.offset ?? 0, duration = timing.duration ?? .6;
  const cut = (seconds - offset) / duration;
  if (!(cut > 0 && cut < 1) || !motion || typeof x !== "number" || typeof y !== "number" ||
      timing.ease === "cut" || timing.ease === "spring" ||
      timing.curve?.some((v, i) => i % 2 && (v < 0 || v > 1))) return;
  const { nodes: knots, times } = motionPath(start, { x, y }, motion);
  const nodes: MotionKnot[] = knots;
  const passes = (timing.cycles ?? 1) * (timing.autoReverse ? 2 : 1);
  const at = travelPosition(motion, timing, cut*passes);
  const finish = travelPosition(motion, timing, passes);
  if (!(at > 0 && at < finish)) return;
  // Bound expansion of untrusted repeat counts before allocating pace tables.
  const peak = nodes.length - 1;
  if (peak < 1 || (passes > 1 && peak * Math.ceil(passes) > 4096) || (timing.autoReverse && nodes[peak].move)) return;
  for (let pass = 1; pass < passes; pass++) {
    const reverse = timing.autoReverse && pass % 2;
    if (timing.autoReverse) {
      const turn = nodes[nodes.length-1];
      turn.handle = turn.incoming;
      turn.independent = true;
    } else {
      nodes.push({ ...nodes[0], move: true });
      times.push(pass);
    }
    for (let i = 1; i <= peak; i++) {
      const j = reverse ? peak-i : i;
      const knot = nodes[j];
      nodes.push(reverse ? { ...knot, incoming: knot.handle, handle: knot.incoming, move: nodes[j+1].move } : {...knot});
      times.push(reverse ? pass+1-times[j] : pass+times[j]);
    }
  }
  const last = knotAt(nodes, times, finish);
  nodes.length = times.length = last+1;
  const right = knotAt(nodes, times, at);
  if (right <= 0 || right >= nodes.length-1) return;
  const middle = { x: nodes[right].x, y: nodes[right].y };
  const end = nodes[nodes.length-1];
  return {
    first: { ...middle, motion: travelPart(nodes.slice(0, right+1), times.slice(0, right+1), motion, timing, start, 0, cut*passes),
      timing: { ease: "linear", duration: seconds - offset, ...(offset && { offset }) } },
    second: { x: end.x, y: end.y, motion: travelPart(nodes.slice(right), times.slice(right), motion, timing, middle, cut*passes, passes),
      timing: { ease: "linear", duration: duration - (seconds - offset) } },
  };
}
