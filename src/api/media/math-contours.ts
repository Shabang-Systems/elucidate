import type { Glyph } from "./math";
import type { Outline } from "../morph/vector";

const outlines = new Map<string, DOMPoint[][]>();

// Each absolute M starts a separate loop, including the counters of 0, 8 etc.
// Sample in glyph space so duplicate characters share one path measurement.
export function glyphOutlines(glyph: Glyph): Outline[] {
  const { path, matrix } = glyph;
  if (!path) return [];
  if (!outlines.has(path)) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const loops = path.split(/(?=M)/).map((part) => {
      element.setAttribute("d", part);
      const length = element.getTotalLength();
      const n = Math.max(64, Math.min(256, Math.ceil(length / 15)));
      return Array.from({ length: n }, (_, i) => element.getPointAtLength((length * i) / n));
    });
    if (outlines.size >= 256) outlines.delete(outlines.keys().next().value!);
    // Match the exterior first, even if a font lists an interior counter first.
    const area = (loop: DOMPoint[]) =>
      Math.abs(
        loop.reduce((sum, point, i) => {
          const next = loop[(i + 1) % loop.length];
          return sum + point.x * next.y - next.x * point.y;
        }, 0),
      );
    outlines.set(
      path,
      loops.sort((a, b) => area(b) - area(a)),
    );
  }
  return outlines.get(path)!.map((loop) => ({
    closed: true,
    knots: [],
    points: loop.map((p) => matrix.transformPoint(p)),
  }));
}
