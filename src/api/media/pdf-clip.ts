import { incoming, type Knot } from "../path";
import type { Point } from "../scene";

// The sign of the cross product gives the side of a directed clip edge.
// A reflected PDF transform can reverse the winding of the whole polygon.
function side(a: Point, b: Point, p: Point) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

type Polygon = { points: Knot[]; rectangle: boolean; winding: number };
export type PdfClip = Polygon | { contours: Knot[][]; evenOdd: boolean };

// Validate once per graphics state. Bound the quadratic convexity check
// and send curves and compound masks to the Bézier intersection engine.
export function convexClip(mask: Knot[], rectangle: boolean): Polygon | undefined {
  if (mask.length < 3 || mask.length > 65 || mask.some(n => n.handle || n.incoming)) return;
  const end = mask[mask.length - 1];
  const count = mask.length - Number(end.x === mask[0].x && end.y === mask[0].y);
  if (count < 3 || count > 64) return;
  let winding = 0;
  for (let i = 0; i < count; i++) {
    const a = mask[i], b = mask[(i + 1) % count];
    for (const p of mask) {
      const distance = side(a, b, p);
      if (Math.abs(distance) < 1e-9) continue;
      if (winding && distance * winding < 0) return;
      winding = Math.sign(distance);
    }
  }
  return { points: mask.slice(0, count), rectangle: rectangle && count === 4, winding };
}

// Sutherland–Hodgman keeps each resulting straight edge editable.
export function clipPolygon(nodes: Knot[], { points: mask, winding }: Polygon, clearance = 0) {
  if (!winding) return [];
  const curved = nodes.some(n => n.handle || n.incoming);
  const count = mask.length;
  for (let i = 0; i < count && nodes.length; i++) {
    const a = mask[i], b = mask[(i + 1) % count];
    // The cubic stays inside a convex clip if its control hull does. Keep
    // original anchors in that case. Otherwise request a curve intersection.
    const threshold = clearance * Math.hypot(b.x - a.x, b.y - a.y);
    const inside = (p: Point) => side(a, b, p) * winding >= threshold;
    if (nodes.every(p => {
      if (!inside(p)) return false;
      if (p.handle && !inside({ x: p.x + p.handle.x, y: p.y + p.handle.y })) return false;
      const control = incoming(p);
      return !control || inside({ x: p.x + control.x, y: p.y + control.y });
    })) continue;
    if (curved || clearance) return undefined;
    const kept: Knot[] = [];
    let prev = nodes[nodes.length - 1];
    let from = side(a, b, prev) * winding;
    for (const p of nodes) {
      const to = side(a, b, p) * winding;
      if (from * to < 0) {
        const t = from / (from - to);
        kept.push({ x: prev.x + t * (p.x - prev.x), y: prev.y + t * (p.y - prev.y), straight: true });
      }
      if (to >= 0) kept.push(p);
      prev = p;
      from = to;
    }
    nodes = kept;
  }
  return nodes;
}
