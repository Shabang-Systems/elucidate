import { incoming } from "../path";
import type { Box, Point } from "../scene";
import { saveMotion, type MotionKnot } from "./motion";

// Measure travel in normalized slide space. Store the distance
// samples separately so each authored segment still has only two anchors.
export function motionTravel(nodes: MotionKnot[], size: Pick<Box, "width" | "height">, previous: Point) {
  const distances = [0], samples: number[][] = [];
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i-1], b = nodes[i];
    if (b.move) {
      distances.push(distances[i-1]);
      samples.push([]);
      continue;
    }
    const into = incoming(b);
    const count = b.straight ? 1 : 48;
    const lengths = [0];
    let last: Point = a;
    for (let j = 1; j <= count; j++) {
      const t = j/count, u = 1-t;
      const axis = (k: keyof Point) => a[k]*u*u*(1+2*t) + b[k]*t*t*(1+2*u) +
        3*t*u*(u*(a.handle?.[k] ?? 0) + t*(into?.[k] ?? 0));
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
