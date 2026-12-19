import { OPS, type Page } from "../../../vendor/pdfjs/pdf.min.mjs";
import { stencilPath, type Stencil } from "./pdf-stencil";
import { rasterSource } from "./pdf-raster";
import { shadingPaint, type Shading } from "./pdf-gradient";
import { maskFromPaint, renderPaint } from "./pdf-mask";
import { appendPath, paintPath } from "./pdf-path";
import { clipPixels } from "./pdf-image-clip";
import type { Artwork, Graphics } from "./pdf";

type Mesh = ["Mesh", number, unknown, unknown, unknown, number[], number[] | null];

export async function paintResource(page: Page, id: unknown) {
  if (typeof id !== "string") return id;
  const pool = id.startsWith("g_") ? page.commonObjs : page.objs;
  return new Promise(resolve => pool.get(id, resolve));
}

// A shading paints the intersection of its bounds, the page and the current
// clip. Reuse the ordinary path importer so the contour remains editable.
export async function paintShading(page: Page, items: Artwork[], state: Graphics,
  op: number, args: unknown[], persist: boolean) {
  const stencil = op === OPS.paintImageMaskXObject;
  const id = stencil ? (args[0] as { data: unknown }).data : args[0];
  const resource = await paintResource(page, id);
  if (!resource) return;
  const pattern = stencil ? undefined : resource as Mesh | Shading;
  const bounds = !pattern ? [0,0,1,1] : pattern[0] === "Mesh" ? pattern[6] ?? pattern[5] : pattern[2];
  const paths: Parameters<typeof appendPath>[0] = [];
  const { width, height } = page.getViewport({ scale: 1 });
  const [x, y, right, bottom] = bounds ?? [0, 0, width, height];
  appendPath(paths, bounds ? state.transform : new DOMMatrix(), [OPS.rectangle], [x, y, right - x, bottom - y]);
  const shapes: Artwork[] = [];
  await paintPath(shapes, paths, stencil ? state : { ...state, fillPattern: undefined }, OPS.fill);
  for (const shape of shapes) {
    const { x, y, width, height } = shape;
    const box = { x, y, width, height };
    if (stencil) {
      const path = stencilPath(resource as Stencil, state.transform);
      if (path !== undefined) {
        items.push(shape);
        return { ...box, path };
      }
      const layer = await renderPaint(page, state.transform, [op], [args], box);
      if (!layer) return;
      items.push(shape);
      return maskFromPaint(layer);
    }
    const paint = pattern?.[0] === "RadialAxial" && shadingPaint(pattern, box, state.transform);
    if (paint && shape.style) {
      shape.style = { ...shape.style, ...paint };
      items.push(shape);
      continue;
    }
    // Mesh patches and two-center cones have no equivalent gradient control.
    const layer = await renderPaint(page, state.transform, [op], [args], box);
    if (!layer) continue;
    const { canvas } = layer;
    const result = document.createElement("canvas");
    result.width = canvas.width;
    result.height = canvas.height;
    const ctx = result.getContext("2d")!;
    const inverse = new DOMMatrix().translate(0, 1).scale(1/width, -1/height).translate(-x, -y);
    clipPixels(ctx, inverse, state.clips ?? []);
    ctx.drawImage(canvas, 0, 0);
    canvas.width = canvas.height = 0;
    const { src, raster } = await rasterSource(result, persist);
    result.width = result.height = 0;
    items.push({ ...box, ...(raster && { raster }), content: { kind: "image", src }, opacity: state.alpha });
  }
}
