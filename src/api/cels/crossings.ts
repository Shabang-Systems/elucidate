import type { Item } from "../../components/scene";
import type { Point } from "../scene";
import { vectorContours } from "../morph/vector";
import { anchor, type Widget } from "./widgets";

type Segment = { box: Item; a: Point; b: Point };
type Crossing = Point & { points: Widget[] };

// Retain exact corners on straight borders, including text and square frames.
export function widgetContours(box: Item) {
  const content = box.content;
  if (content?.kind === "path" || content?.kind === "circle" ||
      (content?.kind === "frame" && content.layout.radius > 0)) return vectorContours(box);
  const { x, y, width, height } = box;
  return [{ closed: true, points: [
    { x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height },
  ] }];
}

// Only compare segments whose x intervals overlap. Keep the local address
// on each participant so the crossing survives translations and rotation.
export function crossings(items: Item[], surface: Point, zoom: number) {
  const segments: Segment[] = [];
  for (const box of items) {
    if (!box.width || !box.height) continue;
    const contours = widgetContours(box);
    for (const contour of contours) {
      const points = contour.points.map((p) => anchor(box, (p.x - box.x) / box.width, (p.y - box.y) / box.height));
      if (contour.closed && points.length) points.push(points[0]);
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i];
        segments.push(a.x <= b.x ? { box, a, b } : { box, a: b, b: a });
      }
    }
  }
  segments.sort((a, b) => a.a.x - b.a.x);
  const hits: Crossing[] = [];
  for (const [i, left] of segments.entries()) {
    const { a, b } = left,
      dx = b.x - a.x,
      dy = b.y - a.y;
    for (let j = i + 1; j < segments.length; j++) {
      const right = segments[j],
        { a: c, b: d } = right;
      if (c.x > b.x + 1e-7) break;
      if (left.box === right.box) continue;
      const ex = d.x - c.x,
        ey = d.y - c.y,
        det = dx * ey - dy * ex;
      if (Math.abs(det) < 1e-9) continue;
      const t = ((c.x - a.x) * ey - (c.y - a.y) * ex) / det,
        s = ((c.x - a.x) * dy - (c.y - a.y) * dx) / det;
      if (t < -1e-7 || t > 1 + 1e-7 || s < -1e-7 || s > 1 + 1e-7) continue;
      const x = a.x + t * dx - surface.x,
        y = a.y + t * dy - surface.y;
      let hit = hits.find((p) => Math.hypot(p.x - x, p.y - y) * zoom < 5);
      if (!hit) {
        hit = { x, y, points: [] };
        hits.push(hit);
      }
      for (const { box } of [left, right]) {
        if (hit.points.some((p) => p.object === box.id)) continue;
        const angle = ((box.rotation ?? 0) * Math.PI) / 180;
        const rx = x + surface.x - box.x - box.width / 2,
          ry = y + surface.y - box.y - box.height / 2;
        const u = 0.5 + (rx * Math.cos(angle) + ry * Math.sin(angle)) / box.width;
        const v = 0.5 + (ry * Math.cos(angle) - rx * Math.sin(angle)) / box.height;
        hit.points.push({ widget: "handle", object: box.id, x, y, u, v, locks: {} });
      }
    }
  }
  return hits;
}
