import { emptyAnimation, entrance } from "../../api/animation";
import { solveWidgets } from "../../api/cels/solve";
import type { Point } from "../../api/scene";

// Keep the stationary handle on the slide, clear of the moving handle.
export function armOrigin(end: Point): Point {
  return { x: end.x + (end.x < 320 ? 120 : -120), y: Math.min(240, Math.max(120, end.y)) };
}

export function constrainArm(hub: Point, { x, y }: Point, distance: number): Point {
  const data = structuredClone(emptyAnimation);
  entrance(data, "slide").changes = {
    hub: { ...hub, widget: "handle", locks: { x: true, y: true } },
    free: { x, y, widget: "handle", locks: {} },
    span: { widget: "measure", a: "hub", b: "free", distance, locks: { distance: true } },
  };
  const free = solveWidgets(data, "slide", 0, {}).get("free")!;
  // Near an edge only part of the orbit fits inside the lesson. Stop at
  // the nearest intersection so the handle stays reachable at full length.
  const inside = (p: Point) => ({ x: Math.min(640, Math.max(0, p.x)), y: Math.min(360, Math.max(0, p.y)) });
  const point = inside(free);
  if (Math.hypot(free.x - point.x, free.y - point.y) < 1e-8) return point;
  const candidates: Point[] = [];
  for (const sign of [-1, 1]) {
    for (const x of [0, 640]) {
      const y = hub.y + sign * Math.sqrt(distance ** 2 - (hub.x - x) ** 2);
      if (y >= -1e-8 && y <= 360 + 1e-8) candidates.push(inside({ x, y }));
    }
    for (const y of [0, 360]) {
      const x = hub.x + sign * Math.sqrt(distance ** 2 - (hub.y - y) ** 2);
      if (x >= -1e-8 && x <= 640 + 1e-8) candidates.push(inside({ x, y }));
    }
  }
  const gap = (p: Point) => Math.hypot(p.x - x, p.y - y);
  return candidates.sort((a, b) => gap(a) - gap(b))[0] ?? point;
}
