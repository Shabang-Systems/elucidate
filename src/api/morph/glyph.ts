import { displayCase } from "../text-format";
import { markerType } from "../list";
import { fontFace } from "../../components/text-metrics";
import { textTracking, type Typography } from "../style";
import type { Run } from "./fragments";
import type { Outline } from "./vector";

// Trace the local font's coverage, including counters, without embedding font data.
// Each directed edge has ink on the right, so holes retain opposite winding.
export function traceInk(data: Uint8ClampedArray, width: number, height: number, x: number, y: number, scale: number) {
  const edges = new Map<number, number[]>();
  const add = (a: number, b: number) => {
    const adjacent = edges.get(a);
    if (adjacent) adjacent.push(b);
    else edges.set(a, [b]);
  };
  const alpha = (u: number, v: number) =>
    u < 0 || u >= width || v < 0 || v >= height ? 0 : data[4 * (v * width + u) + 3];
  const ink = (i: number) => data[4 * i + 3] >= 128;
  const stride = width + 1;
  for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
    const i = row * width + col, p = row * stride + col;
    if (!ink(i)) continue;
    if (!row || !ink(i - width)) add(p, p + 1);
    if (col + 1 === width || !ink(i + 1)) add(p + 1, p + stride + 1);
    if (row + 1 === height || !ink(i + width)) add(p + stride + 1, p + stride);
    if (!col || !ink(i - 1)) add(p + stride, p);
  }
  const outlines: Outline[] = [];
  for (const start of edges.keys()) {
    while (edges.has(start)) {
      let current = start;
      const points = [];
      do {
        const next = edges.get(current)!;
        // Locate the half-coverage crossing between adjacent pixel centers.
        // Tracing pixel corners instead produces stair steps on curved glyphs.
        const col = current % stride, row = Math.floor(current / stride);
        const delta = next[next.length - 1] - current;
        const dx = Math.abs(delta) === 1 ? delta : 0;
        const dy = dx ? 0 : delta / stride;
        const cx = col + dx / 2, cy = row + dy / 2;
        const inside = alpha(cx - dy / 2 - .5, cy + dx / 2 - .5);
        const outside = alpha(cx + dy / 2 - .5, cy - dx / 2 - .5);
        const shift = (127.5 - outside) / (inside - outside) - .5;
        points.push({ x: x + (cx - dy * shift) / scale, y: y + (cy + dx * shift) / scale });
        if (next.length === 1) edges.delete(current);
        current = next.pop()!;
      } while (current !== start);
      outlines.push({ points, closed: true, knots: [] });
    }
  }
  return outlines;
}

export function glyphContours(run: Run, body: Typography, resolution = Math.min(384, Math.max(128, run.height * 3))) {
  const type = run.marker ? markerType(body) : body;
  const canvas = document.createElement("canvas");
  const pad = type.size / 2;
  // A marker's layout box is one em even for multi-digit numbers.
  const width = run.marker ? Math.max(run.width, run.text.length * (type.size + Math.abs(textTracking(body)))) : run.width;
  const scale = Math.min(resolution / type.size, 4096 / (width + 2 * pad));
  canvas.width = Math.ceil((width + 2 * pad) * scale);
  canvas.height = Math.ceil((run.height + 2 * pad) * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.scale(scale, scale);
  const face = fontFace(type);
  ctx.font = `${face.fontStyle} ${face.fontWeight} ${type.size}px ${face.fontFamily}`;
  ctx.fontKerning = type.kerning === false ? "none" : "normal";
  ctx.letterSpacing = textTracking(body) + "px";
  const text = displayCase(run.text, type.casing);
  const metrics = ctx.measureText(text);
  const ascent = metrics.fontBoundingBoxAscent ?? type.size * 0.9;
  const descent = metrics.fontBoundingBoxDescent ?? type.size * 0.2;
  // Canvas has no continuous wdth axis. Match the measured DOM advance.
  const stretch = type.fontWidth && !run.marker && metrics.width && run.width ? run.width / metrics.width : 1;
  if (stretch !== 1) ctx.scale(stretch, 1);
  ctx.fillText(text, pad / stretch, pad + (run.baseline ?? (run.height + ascent - descent) / 2));
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  return traceInk(data, canvas.width, canvas.height, run.x - pad - (run.marker === "end" ? metrics.width : 0), run.y - pad, scale);
}
