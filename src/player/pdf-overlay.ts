import { concatTransformationMatrix, popGraphicsState, pushGraphicsState, rgb, type PDFPage } from "../../vendor/export/pdf-lib.mjs";
import { pageTransform, type Layout } from "../api/media/pdf-layout";
import type { Page } from "../../vendor/pdfjs/pdf.min.mjs";
import type { Item } from "../components/scene";
import { pathData } from "../api/path";
import { defaultCircle } from "../api/style";

export type Overlay = {
  matrix: [number, number, number, number, number, number];
  width: number;
  height: number;
  layers: Item[];
  data?: string;
};

export type SourcePage = { pdf: string; pdfPage: number; pageCount: number; contents?: Uint8Array; overlay?: Overlay };

// Only the original, contiguous bottom layer can be copied. Effects which
// sample the backdrop must be rendered together with the PDF.
export function sourcePage([surface, ...layers]: Item[], sources: { layout: Layout; page: Page }[]): SourcePage | undefined {
  const { pdf, pdfPage = 1 } = layers[0] ?? {};
  if (!pdf || !surface || surface.background || (surface.gradient && surface.gradient.kind !== "none") ||
      (surface.opacity ?? 1) !== 1 || surface.show === false || !sources[pdfPage - 1]) return;
  const { layout, page } = sources[pdfPage - 1];
  const members = layers.slice(0, layout.items.length);
  if (members.some(o => o.pdf !== pdf || (o.pdfPage ?? 1) !== pdfPage)) return;
  const { x, y, width, height } = surface;
  const m = pageTransform(layout, members);
  if (!m || Math.abs(m.a-1)+Math.abs(m.b)+Math.abs(m.e-x)+Math.abs(m.f-y)+
      Math.abs(width-layout.width)+Math.abs(height-layout.height) >= .001) return;
  const source = { pdf, pdfPage, pageCount: sources.length };
  const extra = layers.slice(members.length).filter(o => o.show !== false && o.opacity !== 0);
  if (!extra.length) return source;
  if (extra.some(o => (o.style?.blend && o.style.blend !== "normal") || (o.style?.effect && o.style.effect !== "none"))) return;
  const transform = new DOMMatrix(page.getViewport({ scale: 1 }).transform).inverse().translate(0, height).scale(1, -1);
  const { a, b, c, d, e, f } = transform;
  const local = extra.map(o => ({ ...o, x: o.x - x, y: o.y - y }));
  return { ...source, overlay: { matrix: [a,b,c,d,e,f], width, height, layers: local } };
}

export function vectorOverlay({ content, style, rotation }: Item) {
  const filledPath = content?.kind === "path" && content.closed && style?.strokeWidth === 0;
  return (filledPath || content?.kind === "rectangle" || (content?.kind === "circle" && !content.arc)) &&
    !rotation && !style?.radius && (!style?.gradient || style.gradient.kind === "none");
}

export function ink(color: string) {
  const value = parseInt(color.slice(1, 7), 16);
  return rgb((value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
}

export function alpha(color: string) {
  return parseInt(color.slice(7) || "ff", 16) / 255;
}

// The viewport inverse includes crop offsets, page rotation and UserUnit.
// Keep it local to the added artwork, leaving the source streams untouched.
export function drawOverlay(page: PDFPage, overlay: Overlay, image?: unknown) {
  const { width, height, matrix, layers } = overlay;
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...matrix));
  if (image) page.drawImage(image, { width, height });
  else for (const layer of layers) {
    const { fill, stroke, strokeWidth } = layer.style ?? defaultCircle;
    const opacity = layer.opacity ?? 1;
    const paint = {
      color: ink(fill), opacity: alpha(fill) * opacity,
      borderColor: ink(stroke), borderWidth: strokeWidth, borderOpacity: strokeWidth ? alpha(stroke) * opacity : 0,
    };
    const x = layer.x, y = height - layer.y - layer.height;
    if (layer.content?.kind === "path") {
      const d = pathData(layer.content.nodes, layer.content.closed, layer.width, layer.height);
      page.drawSvgPath(d, { x, y: height - layer.y, color: paint.color, opacity: paint.opacity });
    } else if (layer.content?.kind === "circle") {
      const radius = layer.width / 2;
      page.drawEllipse({ ...paint, x: x + radius, y: y + layer.height / 2, xScale: radius, yScale: radius });
    } else page.drawRectangle({ ...paint, x, y, width: layer.width, height: layer.height });
  }
  page.pushOperators(popGraphicsState());
}
