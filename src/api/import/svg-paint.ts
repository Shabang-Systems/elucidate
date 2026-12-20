import { svgGradient } from "./svg-gradient";
import { svgColor, type defaults } from "./svg-style";
import { intersectFill } from "../media/pdf-intersection";
import type { Artwork } from "../media/pdf";
import type { Box } from "../scene";
import type { PdfClip } from "../media/pdf-clip";
import { contours, incoming, transformKnot, type Knot } from "../path";
import { defaultPath, strokeJoins, type ObjectStyle } from "../style";

export const pictureClip: PdfClip = {
  contours: [[{x:0,y:0}, {x:1,y:0}, {x:1,y:1}, {x:0,y:1}]], evenOdd: false,
};

// Include control points because a curve can cross the edge even when
// every anchor is inside it. Stroke radii follow each transformed axis.
function inkBounds(nodes: Knot[], space: DOMMatrix | Pick<Box, "width" | "height">, radius: number) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const knot of nodes) {
    for (const tangent of [undefined, knot.handle, incoming(knot)]) {
      const x = knot.x + (tangent?.x ?? 0), y = knot.y + (tangent?.y ?? 0);
      const point = "transformPoint" in space ? space.transformPoint({x,y}) : { x:x*space.width, y:y*space.height };
      left = Math.min(left, point.x);
      right = Math.max(right, point.x);
      top = Math.min(top, point.y);
      bottom = Math.max(bottom, point.y);
    }
  }
  const dx = "transformPoint" in space && radius ? radius * Math.hypot(space.a, space.c) : radius;
  const dy = "transformPoint" in space && radius ? radius * Math.hypot(space.b, space.d) : radius;
  return { left:left-dx, top:top-dy, right:right+dx, bottom:bottom+dy };
}

// Applying group opacity separately would darken overlapping ink.
export function applySvgOpacity(layers: Artwork[], start: number, opacity: number) {
  if (opacity === 1 || layers.length === start) return true;
  if (!Number.isFinite(opacity)) return false;
  if (opacity && layers.length - start > 1) {
    const bounds = [];
    for (let i = start; i < layers.length; i++) {
      const { content, style, width, height } = layers[i];
      if (content.kind !== "path") return false;
      const reach = style?.strokeJoin === "miter" && content.nodes.length > 2 ? style.miterLimit ?? 10 : 1;
      const radius = (style?.strokeWidth ?? 0) * reach / 2;
      bounds.push(inkBounds(content.nodes, {width, height}, radius));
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

function appendArtwork({ layers, box, matrix, clips, definition, paint }: Source,
  nodes: Knot[], closed: boolean, style: ObjectStyle, fillPath?: string) {
  if (nodes.length < (closed ? 3 : 2)) return false;
  for (const knot of nodes) transformKnot(knot, matrix);
  if (clips.length) {
    nodes = intersectFill(contours(nodes), false, clips);
    if (!nodes.length) return true;
  }
  for (const knot of nodes) {
    const { x, y } = knot;
    if (!(x >= -1e-7 && x <= 1.0000001 && y >= -1e-7 && y <= 1.0000001)) return false;
    knot.x = Math.min(1, Math.max(0, x));
    knot.y = Math.min(1, Math.max(0, y));
  }
  if (definition && fillPath) {
    const ramp = svgGradient(definition, fillPath, matrix, paint.fillAlpha, paint.viewport, clips.length ? nodes : undefined);
    if (!ramp) return false;
    style = { ...style, ...ramp };
  }
  layers.push({ ...box, content: { kind: "path", tool: "pen", closed, nodes }, style });
  return true;
}

type Source = { clips: PdfClip[]; box: Box; matrix: DOMMatrix; paint: typeof defaults; layers: Artwork[]; definition?: Element | null };

export async function paintPath(source: Source, d?: string | null) {
  const { box, matrix, paint, definition } = source;
  const fill = definition ? "#00000000" : svgColor(paint.fill, paint.fillAlpha, paint.color);
  const stroke = svgColor(paint.stroke, paint.strokeAlpha, paint.color);
  if (!fill || !stroke || !Number.isFinite(paint.width) || paint.width < 0) return false;
  const outlined = stroke !== "#00000000" && paint.width > 0;
  const filled = !!definition || fill !== "#00000000";
  if (!outlined && !filled) return true;
  if (!d) return false;
  const closed = !outlined || /z\s*$/i.test(d);
  const nodes = intersectFill(d, !outlined && paint.evenOdd, [], closed);
  // Only the picture viewport clips ink. Keep interior strokes editable
  // as centerlines and expand boundary strokes before cutting them.
  if (Number.isFinite(paint.viewport.x) && !source.clips.includes(pictureClip)) {
    const reach = paint.join === "miter" && nodes.length > 2 ? paint.miter : 1;
    const bounds = inkBounds(nodes, matrix, outlined ? paint.width * reach / 2 : 0);
    if (bounds.left < -1e-7 || bounds.top < -1e-7 || bounds.right > 1.0000001 || bounds.bottom > 1.0000001) {
      source = { ...source, clips: [...source.clips, pictureClip] };
    }
  }
  const style: ObjectStyle = { ...defaultPath, fill, strokeWidth: 0 };
  if (!outlined) return appendArtwork(source, nodes, true, style, d);
  const cap = ["butt","round","square"].indexOf(paint.cap);
  const join = strokeJoins.findIndex(value => value === paint.join);
  if (!Number.isFinite(paint.offset) || cap < 0 || join < 0 || !Number.isFinite(paint.miter) || paint.miter < 1) return false;
  // A native stroke has a single screen-space width.
  const a = matrix.a * box.width, b = matrix.b * box.height;
  const c = matrix.c * box.width, e = matrix.d * box.height;
  const scale = Math.hypot(a, b);
  const uniform = scale > 0 && Math.abs(Math.hypot(c, e) - scale) < scale * 1e-6 &&
    Math.abs(a*c + b*e) < scale * scale * 1e-6;
  // SVG fills an open contour as if closed but leaves the closing edge unstroked.
  // Resolving even-odd crossings may split the fill into islands. Keep the
  // original stroke intact so joins and dashes follow the source path.
  const splitFill = filled && (!closed || paint.evenOdd);
  if (splitFill) {
    const straight = nodes.length === 2 && !nodes[0].handle && !nodes[1].incoming;
    if (!straight && !appendArtwork(source, intersectFill(d, paint.evenOdd, []), true, { ...style }, d)) return false;
    style.fill = "#00000000";
  }
  if (!source.clips.length && !paint.pattern.length && uniform && (closed || cap !== 2) &&
      !nodes.some(k => k.move) && !/z\s*[^\s]/i.test(d)) {
    const tip = cap === 1 ? "round" : "flat";
    return appendArtwork(source, nodes, closed, {
      ...style, stroke, strokeJoin: strokeJoins[join], miterLimit: paint.miter,
      strokeWidth: paint.width * scale, ...(!closed && { startCap: tip, endCap: tip }),
    }, splitFill ? undefined : d);
  }
  // Expand before transforming so the outline follows nonuniform scaling.
  if (filled && !splitFill && !appendArtwork(source, nodes, true, style, d)) return false;
  const { strokeOutline } = await import("../media/pdf-stroke");
  const outline = await strokeOutline(d, { transform: new DOMMatrix(), width: paint.width, cap, join, miter: paint.miter,
    dash: [paint.pattern, paint.offset] });
  return appendArtwork(source, outline, true, { ...style, fill: stroke });
}
