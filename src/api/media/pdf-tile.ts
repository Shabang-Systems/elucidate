import { OPS, type Page } from "../../../vendor/pdfjs/pdf.min.mjs";
import type { Box } from "../scene";
import { renderPaint } from "./pdf-mask";
import { rasterSource } from "./pdf-raster";

// A quarter turn exchanges the two periods. An oblique lattice has no
// rectangular repeat in general, so render it within each painted contour.
export function patternCell(m: DOMMatrix, dx: number, dy: number): Box | undefined {
  if ((m.a || m.d) && (m.b || m.c)) return;
  const width = Math.abs(m.a * dx) + Math.abs(m.c * dy);
  const height = Math.abs(m.b * dx) + Math.abs(m.d * dy);
  if (width > 0 && height > 0 && Number.isFinite(width + height))
    return { x: m.e, y: m.f, width, height };
}

export type TilePaint = {
  page: Page;
  args: unknown[];
  transform: DOMMatrix;
  persist: boolean;
  cell?: Box;
  source?: Awaited<ReturnType<typeof rasterSource>>;
};

export async function renderTile({ page, args, transform, persist }: TilePaint, box: Box) {
  const { x, y, width, height } = box;
  const list = args[0] === "TilingPattern" ? args[2] as { fnArray: number[]; argsArray: unknown[][] } : undefined;
  const dependencies = list?.fnArray.flatMap((op, i) => op === OPS.dependency ? list.argsArray[i] : []) ?? [];
  // Keep the pattern's page/form basis but draw the rectangle in page pixels.
  const { a, b, c, d, e, f } = transform.inverse();
  const paint = await renderPaint(page, transform,
    [OPS.dependency, OPS.setFillColorN, OPS.transform, OPS.constructPath, OPS.fill],
    [dependencies, args, [a,b,c,d,e,f], [[OPS.rectangle], [x,y,width,height], [x,y,x+width,y+height]], []], box);
  if (!paint) return;
  try {
    return await rasterSource(paint.canvas, persist);
  } finally {
    paint.canvas.width = paint.canvas.height = 0;
  }
}
