import fontkit from "../../vendor/export/fontkit.mjs";
import { fontFiles, loadFontAsset } from "../api/media/font-assets";
import { layerMatrix, pdfFontKey } from "./pdf-batches";
import { concatTransformationMatrix, beginText, endText, PDFOperator, setTextMatrix, setFontAndSize, setFillingColor, setStrokingColor, setLineWidth, setTextRenderingMode, setGraphicsState, type PDFName, popGraphicsState, pushGraphicsState, type PDFDocument, type PDFFont, type PDFPage } from "../../vendor/export/pdf-lib.mjs";
import regular from "../../vendor/carlito/carlito-400-normal.woff?inline";
import bold from "../../vendor/carlito/carlito-700-normal.woff?inline";
import italic from "../../vendor/carlito/carlito-400-italic.woff?inline";
import boldItalic from "../../vendor/carlito/carlito-700-italic.woff?inline";
import { listRows, markerType } from "../api/list";
import { PdfMarkers } from "./pdf-markers";
import { segments } from "../api/morph/fragments";
import { runPaint, runType, textParts } from "../api/text-runs";
import { textRuns } from "../components/animation/text-runs";
import type { Item } from "../components/scene";
import { carlitoUnderline, fontFace, naturalTextSize } from "../components/text-metrics";
import { alpha, ink } from "./pdf-overlay";

const sources = { regular, bold, italic, boldItalic };
class PdfFace {
  readonly metrics: ReturnType<typeof fontkit.create>;
  constructor(readonly bytes: Uint8Array) {
    this.metrics = fontkit.create(bytes);
  }
}

const bundled = new Map<string, PdfFace>();
const embedded = new WeakMap<Blob, PdfFace>();
const prepared = new WeakMap<Item, Map<string, PdfFace>>();

export async function preparePdfText(layer: Item) {
  if (layer.content?.kind !== "text" || !layer.style?.typography) return false;
  const type = layer.style.typography;
  const { text } = layer.content;
  const spans = textParts(type.runs,0,text.length).map(run => ({
    type: runType(type,run), text: text.slice(run.start,run.end),
  }));
  const marker = markerType(type);
  if (type.bullet && type.bullet !== "none" && pdfFontKey(marker)) {
    spans.push({ type: marker, text: listRows(text,type.bullet).map(row => row.marker).join("") });
  }
  const files = new Map<string, PdfFace>();
  try {
    for (const span of spans) {
      const key = pdfFontKey(span.type);
      if (!key) return false;
      let file = files.get(key) ?? bundled.get(key);
      if (!file) {
        const css = fontFace(span.type);
        const faces = await loadFontAsset(span.type.font);
        if (faces) {
          const face = faces.find(f => f.weight === String(css.fontWeight) && f.style === css.fontStyle);
          const source = face && fontFiles.get(face);
          if (!(source instanceof Blob)) return false;
          file = embedded.get(source);
          if (!file) {
            const bytes = new Uint8Array(await source.arrayBuffer());
            file = new PdfFace(bytes);
            embedded.set(source,file);
          }
        } else {
          await document.fonts.load(`${css.fontStyle} ${css.fontWeight} 16px Carlito`);
          const bytes = Uint8Array.from(atob(sources[span.type.face].split(",")[1]), c => c.charCodeAt(0));
          file = new PdfFace(bytes);
          bundled.set(key,file);
        }
      }
      for (const ch of span.text) {
        if (!/\s/u.test(ch) && !file.metrics.hasGlyphForCodePoint(ch.codePointAt(0)!)) return false;
      }
      files.set(key,file);
    }
  } catch {
    // A browser can accept a face that the PDF encoder cannot read.
    return false;
  }
  prepared.set(layer,files);
  return true;
}

// A subset belongs to one output file. Placement comes from the same line
// breaks, rich runs and list markers used when animating the textbox.
export class PdfText {
  private readonly resources = new WeakMap<PDFPage, Map<string,PDFName>>();
  private readonly faces = new Map<string, PDFFont>();
  private readonly markers = new PdfMarkers();
  private readonly baselines = new Map<string,number>();
  constructor(private readonly doc: PDFDocument) {
    doc.registerFontkit(fontkit);
  }

  async draw(page: PDFPage, layer: Item, pageHeight: number) {
    const style = layer.style;
    if (layer.content?.kind !== "text" || !style) return;
    // Wrap before applying the same stretch, transpose and rotation as the canvas.
    const [sx,sy] = layer.stretch ?? [1,1];
    const w = layer.width / Math.max(sx, 1e-9), h = layer.height / Math.max(sy, 1e-9);
    const [width,height] = style.typography?.transpose ? [h,w] : [w,h];
    const local = { ...layer, x:0, y:0, width, height };
    const fragments = textRuns(local,layer.content.text,"line",true);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...layerMatrix(layer,pageHeight,width,height)));
    const resources = this.resources.get(page) ?? new Map<string,PDFName>();
    this.resources.set(page,resources);
    for (const part of fragments) for (const run of [...part.markers,...part.runs]) {
      if (!run.opacity) continue;
      const { type: faceType, fill, stroke, strokeWidth } = runPaint(style, run.offset, !!run.marker);
      const type = run.marker ? markerType(faceType) : faceType;
      const { size } = type;
      const coverage = run.opacity * (layer.opacity ?? 1);
      const opacity = alpha(fill) * coverage;
      const strokeOpacity = strokeWidth ? alpha(stroke) * coverage : 1;
      const face = pdfFontKey(type);
      if (!face) {
        const d = this.markers.path(run, faceType);
        if (d) page.drawSvgPath(d, { x: run.x, y: height - run.y, color: ink(fill), opacity,
          borderColor: ink(stroke), borderWidth: strokeWidth, borderOpacity: strokeOpacity });
        continue;
      }

      const file = prepared.get(layer)!.get(face)!;
      let font = this.faces.get(face);
      if (!font) {
        font = await this.doc.embedFont(file.bytes, {subset:true,features:{liga:false,clig:false}});
        this.faces.set(face,font);
      }
      const key = [face,size,type.lineHeight].join("/");
      let baseline = this.baselines.get(key);
      if (baseline === undefined) {
        baseline = naturalTextSize("M",{...type,runs:undefined},true).baseline!;
        this.baselines.set(key,baseline);
      }
      if (!resources.has(face)) resources.set(face,page.node.newFontDictionary(font.name,font.ref));
      const x = run.marker === "end" ? run.x - font.widthOfTextAtSize(run.text,size) : run.x;
      page.pushOperators(pushGraphicsState());
      if (strokeWidth) page.pushOperators(setLineWidth(strokeWidth), setStrokingColor(ink(stroke)));
      if (opacity < 1 || strokeOpacity < 1) {
        const state = this.doc.context.obj({Type:"ExtGState",ca:opacity,CA:strokeOpacity});
        page.pushOperators(setGraphicsState(page.node.newExtGState("GS",state)));
      }
      // A single TJ preserves selection and line editing. Each adjustment is
      // measured in thousandths of an em relative to the font's own advance.
      const glyphs = segments(run.text,"grapheme").flatMap(({segment}, i) => {
        const glyph = font.encodeText(segment);
        const positions = run.positions;
        if (!positions || i+1 === positions.length) return [glyph];
        const shift = font.widthOfTextAtSize(segment,1000) - (positions[i+1]-positions[i])*1000/size;
        return [glyph,shift];
      });
      const y = height - run.y - baseline;
      const color = ink(fill);
      page.pushOperators(beginText(), setTextRenderingMode(strokeWidth ? 2 : 0), setFillingColor(color), setFontAndSize(resources.get(face)!, size),
        setTextMatrix(1,0,0,1,x,y), PDFOperator.of("TJ",[this.doc.context.obj(glyphs)]), endText());
      page.pushOperators(popGraphicsState());
      // Keep decorations in the same local coordinates as the selectable glyphs.
      if (!run.marker && (type.underline || type.strikethrough)) {
        const metrics = file.metrics;
        const unit = size / metrics.unitsPerEm;
        const paint = { x, width: run.width, color, opacity, borderColor: color, borderWidth: 0, borderOpacity: 0 };
        if (type.underline) {
          const substitute = bundled.has(face);
          const offset = substitute ? carlitoUnderline.offset * size : -metrics.underlinePosition * unit;
          const thickness = substitute ? carlitoUnderline.thickness * size : metrics.underlineThickness * unit;
          page.drawRectangle({ ...paint, y: y - offset - thickness, height: thickness });
        }
        if (type.strikethrough) {
          const { yStrikeoutSize, yStrikeoutPosition } = metrics["OS/2"];
          page.drawRectangle({ ...paint, y: y + (yStrikeoutPosition - yStrikeoutSize / 2) * unit, height: yStrikeoutSize * unit });
        }
      }
    }
    page.pushOperators(popGraphicsState());
  }
}
