import type { defaults } from "./svg-style";
import { intersectFill } from "../media/pdf-intersection";
import type { Artwork } from "../media/pdf";
import type { Box } from "../scene";
import { incoming, transformKnot, type Knot } from "../path";
import { defaultPath, type ObjectStyle } from "../style";

// Applying group opacity separately would darken overlapping ink. The
// control hull bounds each curve even when its tangents overshoot the knots.
export function applySvgOpacity(layers: Artwork[], start: number, opacity: number) {
  if (opacity === 1 || layers.length === start) return true;
  if (!Number.isFinite(opacity)) return false;
  if (opacity && layers.length - start > 1) {
    const bounds = [];
    for (let i = start; i < layers.length; i++) {
      const { content, style, width, height } = layers[i];
      if (content.kind !== "path") return false;
      const radius = (style?.strokeWidth ?? 0) / 2;
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      for (const knot of content.nodes) {
        for (const tangent of [undefined, knot.handle, incoming(knot)]) {
          const x = (knot.x + (tangent?.x ?? 0)) * width;
          const y = (knot.y + (tangent?.y ?? 0)) * height;
          left = Math.min(left, x - radius);
          right = Math.max(right, x + radius);
          top = Math.min(top, y - radius);
          bottom = Math.max(bottom, y + radius);
        }
      }
      bounds.push({ left, right, top, bottom });
    }
    bounds.sort((a,b) => a.left - b.left);
    for (const [i, a] of bounds.entries()) {
      for (let j = i+1; j < bounds.length && bounds[j].left <= a.right; j++) {
        if (bounds[j].bottom >= a.top && bounds[j].top <= a.bottom) return false;
      }
    }
  }
  for (let i = start; i < layers.length; i++) layers[i].opacity = (layers[i].opacity ?? 1) * opacity;
  return true;
}

function appendArtwork(layers: Artwork[], box: Box, matrix: DOMMatrix, nodes: Knot[], closed: boolean, style: ObjectStyle) {
  if (nodes.length < (closed ? 3 : 2)) return false;
  for (const knot of nodes) {
    transformKnot(knot, matrix);
    const { x, y } = knot;
    if (!(x >= -1e-7 && x <= 1.0000001 && y >= -1e-7 && y <= 1.0000001)) return false;
    knot.x = Math.min(1, Math.max(0, x));
    knot.y = Math.min(1, Math.max(0, y));
  }
  layers.push({ ...box, content: { kind: "path", tool: "pen", closed, nodes }, style });
  return true;
}

function svgColor(value: string, opacity: number) {
  if (!Number.isFinite(opacity)) return;
  if (value === "none" || value === "transparent" || !opacity) return "#00000000";
  if (value === "black" || value === "white") value = value === "black" ? "#000000" : "#FFFFFF";
  if (!/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)) return;
  const color = (value.length <= 5 ? value.replace(/[\da-f]/gi, "$&$&") : value).toUpperCase();
  const alpha = Math.round(opacity * parseInt(color.slice(7) || "FF", 16));
  if (!alpha) return "#00000000";
  return color.slice(0, 7) + (alpha === 255 ? "" : alpha.toString(16).padStart(2, "0").toUpperCase());
}

type Source = { box: Box; matrix: DOMMatrix; paint: typeof defaults; layers: Artwork[]; kind: string };

export async function paintPath({ box, matrix, paint, layers, kind }: Source, d?: string | null) {
  const fill = svgColor(kind === "line" ? "none" : paint.fill, paint.fillAlpha);
  const stroke = svgColor(paint.stroke, paint.strokeAlpha);
  if (!fill || !stroke || !Number.isFinite(paint.width) || paint.width < 0) return false;
  const outlined = stroke !== "#00000000" && paint.width > 0;
  if (!outlined && fill === "#00000000") return true;
  if (!d) return false;
  const closed = !outlined || /z\s*$/i.test(d);
  const nodes = intersectFill(d, false, [], closed);
  const style = { ...defaultPath, fill, strokeWidth: 0 };
  if (!outlined) return appendArtwork(layers, box, matrix, nodes, true, style);
  const cap = ["butt","round","square"].indexOf(paint.cap);
  const join = ["miter","round","bevel"].indexOf(paint.join);
  if (!Number.isFinite(paint.offset) || cap < 0 || join < 0 || !Number.isFinite(paint.miter) || paint.miter < 1) return false;
  // A native stroke has a single screen-space width and round joins.
  const a = matrix.a * box.width, b = matrix.b * box.height;
  const c = matrix.c * box.width, e = matrix.d * box.height;
  const scale = Math.hypot(a, b);
  const uniform = scale > 0 && Math.abs(Math.hypot(c, e) - scale) < scale * 1e-6 &&
    Math.abs(a*c + b*e) < scale * scale * 1e-6;
  // SVG fills an open contour as if closed but leaves the closing edge unstroked.
  if (!closed && fill !== "#00000000") {
    const straight = nodes.length === 2 && !nodes[0].handle && !nodes[1].incoming;
    if (!straight && !appendArtwork(layers, box, matrix, intersectFill(d, false, []), true, { ...style })) return false;
    style.fill = "#00000000";
  }
  const smooth = join === 1 || nodes.length === 2 || ["circle","ellipse"].includes(kind);
  if (!paint.pattern.length && uniform && smooth && (closed || cap !== 2) &&
      !nodes.some(k => k.move) && !/z\s*[^\s]/i.test(d)) {
    const tip = cap === 1 ? "round" : "flat";
    return appendArtwork(layers, box, matrix, nodes, closed, {
      ...style, stroke, strokeWidth: paint.width * scale, ...(!closed && { startCap: tip, endCap: tip }),
    });
  }
  // Expand before transforming so the outline follows nonuniform scaling.
  if (closed && fill !== "#00000000" && !appendArtwork(layers, box, matrix, nodes, true, style)) return false;
  const { strokeOutline } = await import("../media/pdf-stroke");
  const outline = await strokeOutline(d, { transform: new DOMMatrix(), width: paint.width, cap, join, miter: paint.miter,
    dash: [paint.pattern, paint.offset] });
  return appendArtwork(layers, box, matrix, outline, true, { ...style, fill: stroke });
}
