import { CanvasGraphics, OPS, type Page } from "../../../vendor/pdfjs/pdf.min.mjs";
import type { Box } from "../scene";

export type SoftMask = Box & { url: string };

// Replay only the mask definition, including its source fonts, shadings and
// transfer function. A white backdrop in the masked pass exposes its alpha.
export async function renderMask(page: Page, transform: DOMMatrix, fnArray: number[], argsArray: unknown[][]) {
  const group = argsArray[0][0] as { bbox: number[]; matrix?: number[] };
  const [x0, y0, x1, y1] = group.bbox;
  const matrix = transform.multiply(new DOMMatrix(group.matrix ?? undefined));
  const corners = [x0, x1].flatMap(x => [y0, y1].map(y => matrix.transformPoint({ x, y })));
  const x = Math.min(...corners.map(p => p.x)), y = Math.min(...corners.map(p => p.y));
  const width = Math.max(...corners.map(p => p.x)) - x;
  const height = Math.max(...corners.map(p => p.y)) - y;
  if (!(width > 0 && height > 0)) return;
  const canvas = document.createElement("canvas");
  const scale = Math.min(4, 4096 / Math.max(width, height), Math.sqrt(4194304 / (width * height)));
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const view = new DOMMatrix().scale(canvas.width / width, canvas.height / height).translate(-x, -y).multiply(transform);
  for (const [i, op] of fnArray.entries()) {
    if (op !== OPS.dependency) continue;
    for (const id of argsArray[i] as string[]) {
      const pool = id.startsWith("g_") ? page.commonObjs : page.objs;
      if (!pool.has(id)) await new Promise(resolve => pool.get(id, resolve));
    }
  }
  const { canvasFactory, filterFactory } = page._transport;
  const graphics = new CanvasGraphics(canvas.getContext("2d")!, page.commonObjs, page.objs, canvasFactory, filterFactory, {});
  const { a, b, c, d, e, f } = view;
  graphics.beginDrawing({ viewport: { transform: [a, b, c, d, e, f], scale }, background: "transparent" });
  try {
    graphics.executeOperatorList({ fnArray, argsArray });
    graphics.setGState([["SMask", true]]);
    graphics.ctx.resetTransform();
    graphics.ctx.fillStyle = "white";
    graphics.ctx.fillRect(0, 0, canvas.width, canvas.height);
    graphics.compose();
    graphics.setGState([["SMask", false]]);
    return { x, y, width, height, url: canvas.toDataURL() };
  } finally {
    graphics.endDrawing();
    canvas.width = canvas.height = 0;
  }
}
