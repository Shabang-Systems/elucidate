import { fillShape } from "../media/pdf-intersection";
import type { Artwork } from "../media/pdf";
import { incoming, pathData, worldKnots, type Knot } from "../path";
import type { Box } from "../scene";
import { transparent } from "../style";

// Include control points because a curve can cross the edge even when
// every anchor is inside it. Stroke radii follow each transformed axis.
export function inkBounds(nodes: Knot[], space: DOMMatrix | Box, radius: number) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const knot of nodes) {
    for (const tangent of [undefined, knot.handle, incoming(knot)]) {
      const x = knot.x + (tangent?.x ?? 0), y = knot.y + (tangent?.y ?? 0);
      const point = "transformPoint" in space ? space.transformPoint({x,y}) : { x:space.x+x*space.width, y:space.y+y*space.height };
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

export type Ink = ReturnType<typeof inkBounds> & {
  layer: Artwork;
  radius: number;
  outline?: ReturnType<typeof fillShape>;
};

// For example, a border surrounds its caption without painting over it.
// Test the centerline against the neighboring box expanded by the stroke.
// A contour can cross the box, lie entirely inside it or enclose it.
export function missesBox(ink: Ink, box: Ink) {
  const { layer } = ink;
  if (layer.content.kind !== "path") return false;
  const path = layer.content;
  const radius = (layer.style?.strokeWidth ?? 0) / 2;
  // Only joins can extend past the stroke radius. Keep the full miter
  // allowance at each knot without widening the straight runs between them.
  if (ink.radius > radius && path.nodes.some(knot => {
    const x = layer.x + knot.x * layer.width, y = layer.y + knot.y * layer.height;
    return x >= box.left - ink.radius && x <= box.right + ink.radius &&
      y >= box.top - ink.radius && y <= box.bottom + ink.radius;
  })) return false;
  const outline = ink.outline ??= fillShape(pathData(worldKnots(path, layer), path.closed), false);
  const x = box.left - radius, y = box.top - radius;
  const right = box.right + radius, bottom = box.bottom + radius;
  if (outline.children?.some(part => {
    const point = part.segments[0]?.point;
    return point && point.x >= x && point.x <= right && point.y >= y && point.y <= bottom;
  })) return false;
  if ((layer.style?.gradient || layer.style?.fill !== transparent) && outline.contains({x, y})) return false;
  return outline.getIntersections(fillShape(`M${x} ${y}H${right}V${bottom}H${x}Z`, false)).length === 0;
}
