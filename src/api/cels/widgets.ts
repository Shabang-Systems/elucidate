import type { Animation, Change } from "../animation";
import type { Box, Point } from "../scene";
import { mixAngle } from "../morph/contour";
import { linkProgress, linkTiming, playbackDuration } from "./timing";

export type Widget = Change &
  Point & {
    widget: "handle" | "measure";
    object?: string;
    u?: number;
    v?: number;
    a?: string;
    b?: string;
    distance?: number;
    angle?: number;
    locks: Record<string, boolean>;
  };

export function widgetsAt(data: Animation, owner: string, index: number, progress = 1) {
  const widgets = new Map<string, Widget>();
  const keys = [owner, ...(data.sequences[owner] ?? []).slice(0, index).map((f) => f.id)];
  for (const key of keys) {
    const step = data.transitions[key];
    if (!step) continue;
    for (const [id, patch] of Object.entries(step.changes)) {
      if (!patch.widget) continue;
      const value = { ...patch } as Widget;
      const old = widgets.get(id);
      // A lock created at the destination must not pull the incoming pose.
      if (index > 0 && key === keys[index] && progress < 1) {
        value.locks = Object.fromEntries(Object.entries(value.locks ?? {}).filter(([axis]) => old?.locks?.[axis]));
      }
      if (old && key === keys[index] && progress < 1) {
        const p = linkProgress(linkTiming(step, id), progress, playbackDuration(step));
        for (const k of ["x", "y", "angle", "distance"] as const) {
          const a = old[k],
            b = value[k];
          if (a !== undefined && b !== undefined) value[k] = k === "angle" ? mixAngle(a, b, p) : a + (b - a) * p;
        }
      }
      widgets.set(id, value);
    }
  }
  return widgets;
}

export function anchor(box: Box & { rotation?: number }, u: number, v: number): Point {
  const angle = ((box.rotation ?? 0) * Math.PI) / 180;
  const x = box.width * (u - 0.5),
    y = box.height * (v - 0.5);
  return {
    x: box.x + box.width / 2 + x * Math.cos(angle) - y * Math.sin(angle),
    y: box.y + box.height / 2 + x * Math.sin(angle) + y * Math.cos(angle),
  };
}

export function polar(a: Point, b: Point) {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    distance: Math.hypot(b.x - a.x, b.y - a.y),
    angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
  };
}

// Least-squares similarity transform. With one point only translation is known.
export function fitHandles(box: Box & { rotation?: number }, handles: Widget[]) {
  let x = 0,
    y = 0,
    u = 0,
    v = 0;
  const n = handles.length;
  for (const h of handles) {
    x += h.x / n;
    y += h.y / n;
    u += h.u! / n;
    v += h.v! / n;
  }
  let dot = 0,
    cross = 0,
    span = 0;
  for (const h of handles) {
    const a = (h.u! - u) * box.width,
      b = (h.v! - v) * box.height;
    dot += a * (h.x - x) + b * (h.y - y);
    cross += a * (h.y - y) - b * (h.x - x);
    span += a * a + b * b;
  }
  const length = Math.hypot(dot, cross);
  const distinct = span > 1e-10 && length > 1e-10;
  const scale = distinct ? length / span : 1;
  const rotation = distinct ? (Math.atan2(cross, dot) * 180) / Math.PI : (box.rotation ?? 0);
  const width = box.width * scale,
    height = box.height * scale;
  const offset = anchor({ x: 0, y: 0, width, height, rotation }, u, v);
  return { x: x - offset.x, y: y - offset.y, width, height, rotation };
}
