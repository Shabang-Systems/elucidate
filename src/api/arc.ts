import type { Point } from "./scene";

export type CircularArc = { start: number; sweep: number; ratio: number };
export const fullCircle: CircularArc = { start: 0, sweep: 360, ratio: 0 };

export function radial(angle: number, radius: number) {
  const radians = angle * Math.PI / 180;
  return { x: Math.cos(radians) * radius, y: Math.sin(radians) * radius };
}

export function arcData({ start, sweep, ratio }: CircularArc, radius: number) {
  const inner = radius * ratio / 100;
  const at = (angle: number, r: number) => {
    const p = radial(angle, r);
    return `${p.x} ${p.y}`;
  };
  const edge = (angle: number, r: number, degrees: number) =>
    `A${r} ${r} 0 ${Number(Math.abs(degrees) > 180)} ${Number(degrees > 0)} ${at(angle + degrees, r)}`;
  if (Math.abs(sweep) === 360) {
    // Separate closed subpaths avoid a radial seam in the outline of a full ring.
    const ring = (r: number) => `M${at(0, r)}${edge(0, r, 180)}${edge(180, r, 180)}Z`;
    return ring(radius) + (inner ? ring(inner) : "");
  }
  const outer = `M${at(start, radius)}${edge(start, radius, sweep)}`;
  return outer + (inner ? `L${at(start + sweep, inner)}${edge(start + sweep, inner, -sweep)}Z` : "L0 0Z");
}

export function dragArc(arc: CircularArc, field: keyof CircularArc, offset: Point, radius: number): CircularArc {
  if (field === "ratio") {
    return { ...arc, ratio: Math.min(99, Math.round(Math.hypot(offset.x, offset.y) / radius * 100)) };
  }
  const angle = Math.round(Math.atan2(offset.y, offset.x) * 180 / Math.PI);
  if (field === "start") return { ...arc, start: (angle + 360) % 360 };
  const turn = (angle - arc.start + 720) % 360;
  const clockwise = Math.abs(arc.sweep) === 360 ? turn > 180 : arc.sweep > 0;
  const sweep = turn < 2 || turn > 358 ? 360 : clockwise ? turn : turn - 360;
  return { ...arc, sweep };
}
