import { pathData } from "../path";
import type { ImageCrop } from "../scene";
import type { PdfClip } from "./pdf-clip";

// PDF uses bottom-left unit coordinates for images. Keep axis-aligned
// crops editable even when the same image has additional curved masks.
export function imageClip(inverse: DOMMatrix, clips: PdfClip[], includePaths = true) {
  let left = 0, bottom = 0, right = 1, top = 1;
  const masks: PdfClip[] = [];
  for (const clip of clips) {
    if ("points" in clip && (clip.rectangle || (includePaths && clip.winding && clip.points.length >= 4))) {
      // A convex contour with only horizontal and vertical edges is a
      // rectangle, even when a PDF writer subdivides or reverses an edge.
      const points = clip.points.map(point => inverse.transformPoint(point));
      if (points.every((a, i) => {
        const b = points[(i + 1) % points.length];
        return Math.abs(a.x - b.x) <= 1e-7 || Math.abs(a.y - b.y) <= 1e-7;
      })) {
        const xs = points.map(p => p.x), ys = points.map(p => p.y);
        left = Math.max(left, Math.min(...xs));
        right = Math.min(right, Math.max(...xs));
        bottom = Math.max(bottom, Math.min(...ys));
        top = Math.min(top, Math.max(...ys));
        if (left >= right || bottom >= top) return;
        continue;
      }
    }
    masks.push(clip);
  }
  const edges: ImageCrop = [left, 1 - top, 1 - right, bottom];
  for (const [i, edge] of edges.entries()) if (edge < 1e-12) edges[i] = 0;
  return { left, bottom, right, top, edges, masks };
}

export function clipGeometry(mask: PdfClip) {
  const paths = "points" in mask ? [mask.points] : mask.contours;
  return {
    path: paths.map(nodes => pathData(nodes, true)).join(""),
    evenOdd: "evenOdd" in mask && mask.evenOdd,
  };
}

// Apply each mask in page coordinates. One compound path per mask preserves
// holes, while successive clip operations intersect nested graphics states.
export function clipPixels(ctx: CanvasRenderingContext2D, inverse: DOMMatrix, masks: PdfClip[]) {
  const { width, height } = ctx.canvas;
  ctx.setTransform(width, 0, 0, -height, 0, height);
  ctx.transform(inverse.a, inverse.b, inverse.c, inverse.d, inverse.e, inverse.f);
  for (const mask of masks) {
    const { path, evenOdd } = clipGeometry(mask);
    ctx.clip(new Path2D(path), evenOdd ? "evenodd" : "nonzero");
  }
  ctx.resetTransform();
}
