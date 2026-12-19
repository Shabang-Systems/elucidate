import { pdfFontReference } from "./document-fonts";
import { pageGlyphs } from "./pdf-glyphs";
import { readAsset, saveAsset } from "./assets";
import { CMapReaderFactory, StandardFontDataFactory } from "./pdf-fonts";
import { AnnotationMode, getDocument, GlobalWorkerOptions, OPS, type OptionalContent, type Page } from "../../../vendor/pdfjs/pdf.min.mjs";
import worker from "../../../vendor/pdfjs/pdf.worker.min.mjs?worker&url";
import { convexClip, type PdfClip } from "./pdf-clip";
import type { Box, Content } from "../scene";
import type { ObjectStyle } from "../style";
import { defaultFrame, transparent } from "../style";
import { appendPath, boundsClip, paintPath } from "./pdf-path";
import { textDefaults, textOperator } from "./pdf-text";
import { applyGraphics, groupGraphics, paintComposite } from "./pdf-graphics";
import { documentMasks, type ImageMask, type MaskLayer } from "./pdf-mask-layout";
import type { Shading } from "./pdf-gradient";
import { paintResource, paintShading } from "./pdf-shading";
import { maskFromPaint, renderPaint, type SoftMask } from "./pdf-mask";
import type { Raster } from "./pdf-raster";
import { patternCell, renderTile, type TilePaint } from "./pdf-tile";
import { paintImage, type ImagePaint, type ImageSources } from "./pdf-image";

GlobalWorkerOptions.workerSrc = worker;
export type Artwork = Box & { beforeCrop?: ImageMask; clipMasks?: SoftMask[]; raster?: Raster; content: Content; style?: ObjectStyle; rotation?: number; opacity?: number };
export type PaintStream = {
  images: ImagePaint[];
  text: ({ index: number; inverse: DOMMatrix; em: number; rise: number } | null)[];
  forms: PaintStream[];
};
export type Appearance = { id: string; rect: number[]; fit: [number, number, number, number, number, number] };
type Pattern = TilePaint | { shading: Shading; transform: DOMMatrix; fallback?: TilePaint };
export type Graphics = typeof textDefaults & {
  transform: DOMMatrix;
  patternBase: DOMMatrix;
  fillPattern?: Pattern;
  strokePattern?: Pattern;
  clips?: PdfClip[];
  blend?: ObjectStyle["blend"];
  isolation?: MaskLayer["isolation"];
  mask?: SoftMask;
  cap: number;
  join: number;
  miter: number;
  dash?: [number[], number];
  width: number;
  fill: string;
  stroke: string;
  alpha: number;
  strokeAlpha: number;
};
const imageOps = [
  OPS.paintInlineImageXObject,
  OPS.paintImageXObject,
  OPS.paintInlineImageXObjectGroup,
  OPS.paintImageXObjectRepeat,
];

// Each annotation starts a new stream. Its clip uses page coordinates,
// while its artwork uses the fitted appearance matrix.
function pageGraphics(viewport: DOMMatrix, appearance?: unknown[]): Graphics {
  const [, rect, fit, matrix] = (appearance ?? []) as (number[] | undefined)[];
  const transform = appearance ? viewport.multiply(new DOMMatrix(fit)).multiply(new DOMMatrix(matrix)) : viewport;
  return {
    ...textDefaults,
    transform, patternBase: transform,
    clips: rect ? [boundsClip(viewport, rect)] : undefined,
    cap: 0,
    join: 0,
    miter: 10,
    width: 1,
    fill: "#000000",
    stroke: "#000000",
    alpha: 1,
    strokeAlpha: 1,
  };
}

async function decodePage(page: Page, persist: boolean, layers: OptionalContent, images: ImageSources) {
  const visibility = [true];
  const { width, height, transform } = page.getViewport({ scale: 1 });
  const { fnArray, argsArray } = await page.getOperatorList({ annotationMode: AnnotationMode.ENABLE });
  const items: Artwork[] = [];
  const appearances: Appearance[] = [];
  const patternBase = new DOMMatrix(transform);
  let state = pageGraphics(patternBase);
  const stack: Graphics[] = [];
  let clipping: number | undefined;
  const paths: Parameters<typeof appendPath>[0] = [];
  const masks = new Map<number, MaskLayer>();
  let pending: SoftMask | undefined;
  // Each invocation has its own offsets, even when two forms share
  // the same resource. Invisible paints still occupy a stream slot.
  const paints: PaintStream = { images: [], text: [], forms: [] };
  const streams = [paints];
  for (let i = 0; i < fnArray.length; i++) {
    const op = fnArray[i];
    const args = argsArray[i] ?? [];
    const start = items.length;
    if (op === OPS.beginAnnotation) {
      const [id, rect, fit] = args as [string, number[], Appearance["fit"]];
      appearances.push({ id, rect, fit });
      state = pageGraphics(patternBase, args);
      stack.length = paths.length = 0;
      visibility.length = 1;
      pending = clipping = undefined;
      streams.length = 0;
      continue;
    }
    if (op === OPS.endAnnotation) {
      streams.push(paints);
      continue;
    }
    if (op === OPS.paintFormXObjectBegin && streams.length) {
      const form: PaintStream = { images: [], text: [], forms: [] };
      streams[streams.length - 1].forms.push(form);
      streams.push(form);
    }
    if (op === OPS.paintFormXObjectEnd && streams.length > 1) streams.pop();
    let stencil: SoftMask | undefined;
    if (op === OPS.beginMarkedContent || op === OPS.beginMarkedContentProps) {
      const optional = op === OPS.beginMarkedContentProps && args[0] === "OC" && args[1];
      visibility.push(visibility[visibility.length - 1] && (!optional || layers.isVisible(args[1])));
    } else if (op === OPS.endMarkedContent && visibility.length > 1) visibility.pop();
    if (op === OPS.beginGroup && (args[0] as { smask?: object }).smask) {
      const begin = i;
      let depth = 1;
      while (++i < fnArray.length) {
        if (fnArray[i] === OPS.beginGroup) depth++;
        if (fnArray[i] === OPS.endGroup && --depth === 0) break;
      }
      const paint = await renderPaint(page, state.transform, fnArray.slice(begin, i + 1), argsArray.slice(begin, i + 1));
      pending = paint && maskFromPaint(paint);
      continue;
    }
    if (op === OPS.beginGroup) {
      stack.push(state);
      const group = args[0] as { isolated?: boolean; knockout?: boolean };
      state = groupGraphics(state, group.isolated, group.knockout);
    } else if (op === OPS.save || op === OPS.paintFormXObjectBegin) {
      stack.push({ ...state });
      if (args[0]) state.transform = state.transform.multiply(new DOMMatrix(args[0] as number[]));
      if (op === OPS.paintFormXObjectBegin) state.patternBase = state.transform;
      // A form clips to its own bounds after applying the form matrix.
      // Keep the caller's clip stack intact for the matching restore.
      if (op === OPS.paintFormXObjectBegin && args[1]) {
        const clip = boundsClip(state.transform, args[1] as number[]);
        state.clips = [...(state.clips ?? []), clip];
      }
    } else if (op === OPS.restore || op === OPS.paintFormXObjectEnd || op === OPS.endGroup) state = stack.pop() ?? state;
    else if (op === OPS.transform) state.transform = state.transform.multiply(new DOMMatrix(args as number[]));
    else if (op === OPS.setLineWidth) applyGraphics(state, "LW", Number(args[0]));
    else if (op === OPS.setLineCap) applyGraphics(state, "LC", Number(args[0]));
    else if (op === OPS.setLineJoin) applyGraphics(state, "LJ", Number(args[0]));
    else if (op === OPS.setMiterLimit) applyGraphics(state, "ML", Number(args[0]));
    else if (op === OPS.setDash) applyGraphics(state, "D", args);
    else if (op === OPS.setFillColorN || op === OPS.setStrokeColorN) {
      const field = op === OPS.setFillColorN ? "fillPattern" : "strokePattern";
      if (args[0] === "TilingPattern") {
        const transform = state.patternBase;
        const basis = transform.multiply(new DOMMatrix((args[3] ?? undefined) as number[] | undefined));
        const cell = patternCell(basis, Number(args[5]), Number(args[6]));
        const tile: TilePaint = { page, args, transform, persist, cell };
        if (cell) tile.source = await renderTile(tile, cell);
        state[field] = tile;
        continue;
      }
      const shading = args[0] === "Shading" ? await paintResource(page, args[1]) : undefined;
      // Pattern coordinates are relative to the page or enclosing form,
      // independent of transforms applied to the individual paths.
      const fallback = { page, args, transform: state.patternBase, persist };
      state[field] = Array.isArray(shading) && shading[0] === "RadialAxial" ? {
        shading: shading as Shading,
        fallback,
        transform: args[2] ? state.patternBase.multiply(new DOMMatrix(args[2] as number[])) : state.patternBase,
      } : Array.isArray(shading) && shading[0] === "Mesh" ? fallback : undefined;
    } else if (op === OPS.setFillRGBColor || op === OPS.setStrokeRGBColor ||
               op === OPS.setFillTransparent || op === OPS.setStrokeTransparent) {
      const fill = op === OPS.setFillRGBColor || op === OPS.setFillTransparent;
      state[fill ? "fillPattern" : "strokePattern"] = undefined;
      state[fill ? "fill" : "stroke"] = op === OPS.setFillTransparent || op === OPS.setStrokeTransparent
        ? transparent : "#" + Array.from(args, n => Number(n).toString(16).padStart(2, "0")).join("");
    } else if (op === OPS.setGState) {
      for (const [key, value] of args[0] as [string, unknown][]) {
        if (key === "SMask") {
          state.mask = value ? pending : undefined;
          pending = undefined;
        } else if (key === "Font" && Array.isArray(value)) {
          await textOperator(page, items, state, OPS.setFont, value);
        } else applyGraphics(state, key, value);
      }
    } else if (op === OPS.constructPath)
      appendPath(paths, state.transform, args[0] as number[], args[1] as number[]);
    else if (op === OPS.clip || op === OPS.eoClip) clipping = op;
    else if (op >= OPS.stroke && op <= OPS.endPath) {
      if (op !== OPS.endPath) await paintPath(items, paths, state, op);
      // A clip takes effect after the current path has been painted.
      if (clipping !== undefined) {
        const polygon = paths.length === 1 ? convexClip(paths[0].nodes, !!paths[0].rectangle) : undefined;
        const clip = polygon ?? { contours: paths.map(path => path.nodes), evenOdd: clipping === OPS.eoClip };
        state.clips = [...(state.clips ?? []), clip];
      }
      clipping = undefined;
      paths.length = 0;
    } else if (op >= OPS.beginText && op <= OPS.showText) await textOperator(page, items, state, op, args);
    else if (op === OPS.paintSolidColorImageMask) await paintPath(items, [], state, op);
    else if (op === OPS.shadingFill || op === OPS.paintImageMaskXObject)
      stencil = await paintShading(page, items, state, op, args, persist);
    else if (imageOps.includes(op)) await paintImage(page, items, state, op, args, persist, images,
      streams[streams.length - 1]?.images);
    if (streams.length && op === OPS.showText) {
      streams[streams.length - 1].text.push(items.length === start + 1 && state.mode < 4 && !state.font.vertical
        ? { index: start, inverse: state.transform.multiply(state.line).inverse(), em: state.size * state.scale, rise: state.rise } : null);
    }
    for (let j = start; j < items.length; j++) {
      paintComposite(state, items[j], masks, j, stencil);
      // Preserve text advances and paint indices even inside hidden layers.
      if (!visibility[visibility.length - 1]) items[j].opacity = 0;
    }
    if (items.length > 10000) throw new Error("pdf_too_complex");
  }
  if (!items.length)
    items.push({
      x: 0,
      y: 0,
      width,
      height,
      content: { kind: "rectangle" },
      style: { ...defaultFrame, fill: transparent },
    });
  return { width, height, items, masks, paints, appearances };
}

const pages = new Map<string, Promise<Source[]>>();
type Source = { task: ReturnType<typeof getDocument>; page: Page; layout: Awaited<ReturnType<typeof decodePage>> };

async function openPdf(file: Blob, persist: boolean): Promise<Source[]> {
  if (file.size > 64 * 1024 * 1024) throw new Error("pdf_too_large");
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    StandardFontDataFactory,
    CMapReaderFactory,
    useWorkerFetch: false,
    disableFontFace: true,
    fontExtraProperties: true,
    maxImageSize: 16_777_216,
    stopAtErrors: true,
  });
  try {
    const pdf = await task.promise;
    const layers = await pdf.getOptionalContentConfig();
    const opened: Source[] = [];
    const images: ImageSources = new WeakMap();
    let count = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const layout = await decodePage(page, persist, layers, images);
      count += layout.items.length;
      if (count > 20000) throw new Error("pdf_too_complex");
      opened.push({ task, page, layout });
    }
    return opened;
  } catch (error) {
    await task.destroy();
    throw error;
  }
}

export async function decodePdf(file: File) {
  const opened = await openPdf(file, true);
  // The PDF parser has verified the contents, even if the file picker omitted the MIME type.
  const src = await saveAsset(file.type === "application/pdf" ? file : file.slice(0,file.size,"application/pdf"));
  documentMasks.set(src, opened.map(source => source.layout.masks));
  pages.set(src, Promise.resolve(opened));
  const layouts = opened.map(({ page, layout: { width, height, items } }) => {
    // A template can carry a label's style to text with no PDF provenance.
    // Keep the unqualified source name in the cached page for older decks.
    const artwork = items.slice();
    for (const [index, run] of pageGlyphs(page)) {
      const item = items[index], style = item.style;
      const font = pdfFontReference(src, run);
      if (font && style?.typography)
        artwork[index] = { ...item, style: { ...style, typography: { ...style.typography, font } } };
    }
    return { width, height, items: artwork };
  });
  return { src, layouts };
}

export function pdfPages(src: string) {
  let found = pages.get(src);
  if (!found) {
    found = readAsset(src).then((file) => openPdf(file, false));
    pages.set(src, found);
    void found.then(opened => {
      if (pages.get(src) === found) documentMasks.set(src, opened.map(source => source.layout.masks));
    }, () => {
      if (pages.get(src) === found) pages.delete(src);
    });
  }
  return found;
}

// Deck edits can remove all artwork from a file while retaining its fonts.
// Only release a worker once neither source objects nor font references need it.
export function retainPdfs(sources: readonly string[]) {
  for (const [src, pending] of pages) {
    if (sources.includes(src)) continue;
    pages.delete(src);
    documentMasks.delete(src);
    void pending.then((document) => document[0]?.task.destroy()).catch(console.error);
  }
}

export async function pdfSource(src: string, number = 1) {
  const page = (await pdfPages(src))[number - 1];
  if (!page) throw new Error("pdf_page_missing");
  return page;
}
