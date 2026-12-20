import { PDFOperator, asPDFNumber, concatTransformationMatrix, popGraphicsState, pushGraphicsState, setLineJoin, rgb, type PDFPage } from "../../vendor/export/pdf-lib.mjs";
import { blendsWithBackdrop, sourceMask } from "../api/media/pdf-mask-layout";
import { pageTransform, type Layout } from "../api/media/pdf-layout";
import type { Page } from "../../vendor/pdfjs/pdf.min.mjs";
import type { Item } from "../components/scene";
import paper from "../api/media/pdf-geometry";
import { pathMarker } from "../api/path-marker";
import { incoming, pathData, worldKnots, contours, type Knot } from "../api/path";
import { layerMatrix, pdfBatches, type Batch } from "./pdf-batches";
import { defaultJoin, defaultCircle, type Cap } from "../api/style";

export type Overlay = {
  annotations?: ReturnType<typeof import("./pdf-original").annotationForms>;
  matrix: [number, number, number, number, number, number];
  batches: Batch[];
};

export type SourcePage = { pdf: string; pdfPage: number; pageCount: number; contents?: Uint8Array; forms?: import("./pdf-stream").FormEdit[]; overlay?: Overlay };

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
  if (extra.some(o => blendsWithBackdrop(o.style, sourceMask(o)) || (o.style?.effect && o.style.effect !== "none"))) return;
  const transform = new DOMMatrix(page.getViewport({ scale: 1 }).transform).inverse().translate(0, height).scale(1, -1);
  const { a, b, c, d, e, f } = transform;
  const batches = pdfBatches([surface, ...extra]) ?? [{
    mode: "snapshot" as const, width, height,
    layers: extra.map(o => ({ ...o, x: o.x - x, y: o.y - y })),
  }];
  return { ...source, overlay: { matrix: [a,b,c,d,e,f], batches } };
}

export function ink(color: string) {
  const value = parseInt(color.slice(1, 7), 16);
  return rgb((value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
}

export function alpha(color: string) {
  return parseInt(color.slice(7) || "ff", 16) / 255;
}

// SVG markers face away from the shaft. A coincident control point
// defers direction to the next control or endpoint of the same segment.
function drawMarker(page: PDFPage, cap: Cap, marker: ReturnType<typeof pathMarker>,
  points: Knot[], start: boolean,
  { borderWidth: width, borderColor: color, borderOpacity: opacity }: { borderWidth: number; borderColor: ReturnType<typeof ink>; borderOpacity: number }) {
  if (!marker.d && !marker.ellipse) return;
  const tip = points[start ? 0 : points.length - 1];
  const neighbor = points[start ? 1 : points.length - 2];
  const straight = start ? neighbor.straight : tip.straight;
  const near = start ? tip.handle : incoming(tip);
  const far = start ? incoming(neighbor) : neighbor.handle;
  const dx = tip.x - neighbor.x, dy = tip.y - neighbor.y;
  const vx = dx - (far?.x ?? 0), vy = dy - (far?.y ?? 0);
  const angle = !straight && near && (near.x || near.y) ? Math.atan2(-near.y,-near.x)
    : !straight && (vx || vy) ? Math.atan2(vy,vx) : Math.atan2(dy,dx);
  const c = Math.cos(angle)*width, s = Math.sin(angle)*width;
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(c,-s,s,c,tip.x,-tip.y));
  if (marker.ellipse) {
    page.drawEllipse({ x:0, y:0, xScale:marker.ellipse[0], yScale:marker.ellipse[1], color, opacity,
      borderColor:color, borderWidth:0, borderOpacity:0 });
  } else if (cap === "arrow") {
    page.pushOperators(setLineJoin(marker.inset ? 0 : 1));
    page.drawSvgPath(marker.d!, { x:0, y:0, borderColor:color, borderWidth:1, borderOpacity:opacity, borderLineCap:1 });
  } else page.drawSvgPath(marker.d!, { x:0, y:0, color, opacity });
  page.pushOperators(popGraphicsState());
}

export function drawVectors(page: PDFPage, {height, layers}: Batch) {
  for (const item of layers) {
    // Draw in the original box so the transform scales strokes and tips too.
    const [sx, sy] = item.stretch ?? [1,1];
    const layer = sx === 1 && sy === 1 ? item : {
      ...item, width: item.width / Math.max(sx, 1e-9), height: item.height / Math.max(sy, 1e-9),
    };
    const { fill, stroke, strokeWidth, strokeJoin = defaultJoin(layer.content?.kind), miterLimit = 10 } = layer.style ?? defaultCircle;
    const opacity = layer.opacity ?? 1;
    const paint = {
      color: ink(fill), opacity: alpha(fill) * opacity,
      borderColor: ink(stroke), borderWidth: strokeWidth, borderOpacity: strokeWidth ? alpha(stroke) * opacity : 0,
    };
    page.pushOperators(pushGraphicsState(), setLineJoin(strokeJoin === "miter" ? 0 : strokeJoin === "round" ? 1 : 2),
      PDFOperator.of("M", [asPDFNumber(miterLimit)]));
    const transformed = layer !== item || !!item.rotation;
    if (transformed) page.pushOperators(
      concatTransformationMatrix(...layerMatrix(item, height, layer.width, layer.height)));
    const x = transformed ? 0 : layer.x;
    const y = transformed ? 0 : height - layer.y - layer.height;
    if (layer.content?.kind === "path") {
      const { nodes, closed } = layer.content;
      const { startCap = "round", endCap = "round", startCapSize, endCapSize } = layer.style ?? defaultCircle;
      const start = pathMarker(startCap,startCapSize), end = pathMarker(endCap,endCapSize);
      const simple = closed || (startCap === endCap && ["round","flat","square"].includes(startCap));
      // Trim the actual cubic so the PDF contains an editable centerline.
      const d = simple || !(start.inset || end.inset) ? pathData(nodes,closed,layer.width,layer.height)
        : contours(nodes).map(part => {
          const path = new paper.Path(pathData(part,false,layer.width,layer.height));
          if (path.length <= (start.inset+end.inset)*strokeWidth) return "";
          if (end.inset) path.splitAt(path.length-end.inset*strokeWidth);
          return start.inset ? path.splitAt(start.inset*strokeWidth)?.pathData ?? "" : path.pathData;
        }).join("");
      const top = y + layer.height;
      if (d) page.drawSvgPath(d, { ...paint, x, y:top, color:closed ? paint.color : undefined,
        borderLineCap: simple ? startCap === "square" ? 2 : startCap === "round" ? 1 : 0 : 0 });
      if (!simple && strokeWidth) {
        const points = worldKnots(layer.content,{x,y:-top,width:layer.width,height:layer.height});
        drawMarker(page,startCap,start,points,true,paint);
        drawMarker(page,endCap,end,points,false,paint);
      }
    } else if (layer.content?.kind === "circle") {
      const radius = layer.width / 2;
      page.drawEllipse({ ...paint, x: x + radius, y: y + layer.height / 2, xScale: radius, yScale: radius });
    } else page.drawRectangle({ ...paint, x, y, width: layer.width, height: layer.height });
    page.pushOperators(popGraphicsState());
  }
}
