import type { Box } from "../scene";
import type { Gradient } from "../style";

type Pair = [number, number];
type Stops = [number, string][];
export type Shading = ["RadialAxial", "axial" | "radial", number[] | null, Stops, Pair, Pair, number, number];

// Restrict a ramp to the painted interval. An endpoint inside a segment
// needs its interpolated color, even when both stops lie outside the box.
function sample(stops: Stops, t: number) {
  const i = stops.findIndex(([offset]) => offset >= t);
  if (i < 0) return stops[stops.length - 1][1];
  if (!i || stops[i][0] === t) return stops[i][1];
  const [lo, left] = stops[i - 1], [hi, right] = stops[i];
  const ratio = (t - lo) / (hi - lo);
  return "#" + [1, 3, 5, 7].map(j => {
    const a = parseInt(left.slice(j, j+2) || "ff", 16);
    const b = parseInt(right.slice(j, j+2) || "ff", 16);
    return Math.round(a + (b-a)*ratio).toString(16).padStart(2, "0");
  }).join("").replace(/^(.{6})ff$/, "$1");
}

export function shadingPaint(pattern: Shading, box: Box, matrix: DOMMatrix) {
  const [, kind, , colors, [x, y], [endX, endY], r0, r1] = pattern;
  if (!colors.length) return;
  const ramp: Stops = colors.map(([offset, color]) => [offset, color === "transparent" ? "#00000000" : color]);
  if (ramp.some(([, color]) => !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color))) return;
  let lo = 0, hi = 1;
  const gradient: Gradient = { kind: kind === "axial" ? "linear" : "radial", color: "" };
  if (kind === "axial") {
    // Map the box axes back to shading space. This preserves angles under
    // nonuniform scales, reflection and shear.
    const inv = matrix.inverse();
    const dx = endX - x, dy = endY - y, length = dx*dx + dy*dy;
    const origin = inv.transformPoint(box);
    const start = ((origin.x - x)*dx + (origin.y - y)*dy) / length;
    const u = box.width * (inv.a*dx + inv.b*dy) / length;
    const v = box.height * (inv.c*dx + inv.d*dy) / length;
    lo = start + Math.min(0, u) + Math.min(0, v);
    hi = start + Math.max(0, u) + Math.max(0, v);
    gradient.angle = (Math.atan2(v, u) * 180 / Math.PI + 360) % 360;
    gradient.scaled = true;
  } else {
    const { a, b, c, d } = matrix;
    const rx = Math.hypot(a, c), ry = Math.hypot(b, d);
    if (Math.abs(a*b + c*d) > 1e-7*rx*ry || !rx || !ry || r0 === r1) return;
    const center = matrix.transformPoint(r0 > r1 ? {x,y} : {x:endX, y:endY});
    // Extrapolate the two circles to radius zero. The inner disk is
    // represented by a constant part of the ramp up to the first stop.
    if (x !== endX || y !== endY) {
      const dx = (x-endX)/(r1-r0), dy = (y-endY)/(r1-r0);
      if (Math.hypot(dx,dy) > 1) return;
      gradient.focus = [(a*dx+c*dy)/rx, (b*dx+d*dy)/ry];
    }
    const radius = Math.max(r0, r1);
    if (r0 > r1) ramp.reverse().forEach(stop => { stop[0] = 1 - stop[0]; });
    lo = -Math.min(r0, r1) / Math.abs(r1 - r0);
    gradient.ellipse = [(center.x-box.x)/box.width, (center.y-box.y)/box.height,
      radius*rx/box.width, radius*ry/box.height];
  }
  if (!Number.isFinite(hi - lo) || hi <= lo) return;
  gradient.color = sample(ramp, hi);
  const stops = ramp.filter(([t]) => t > lo && t < hi)
    .map(([t, color]) => ({ offset: (t-lo)/(hi-lo), color }));
  if (stops.length) gradient.stops = stops;
  return { fill: sample(ramp, lo), gradient };
}
