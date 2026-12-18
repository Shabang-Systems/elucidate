import fontkit from "../../vendor/export/fontkit.mjs";
import { layerMatrix } from "./pdf-batches";
import { concatTransformationMatrix, beginText, endText, PDFOperator, setTextMatrix, setFontAndSize, setFillingColor, setGraphicsState, type PDFName, popGraphicsState, pushGraphicsState, type PDFDocument, type PDFFont, type PDFPage } from "../../vendor/export/pdf-lib.mjs";
import regular from "../../vendor/carlito/carlito-400-normal.woff?inline";
import bold from "../../vendor/carlito/carlito-700-normal.woff?inline";
import italic from "../../vendor/carlito/carlito-400-italic.woff?inline";
import boldItalic from "../../vendor/carlito/carlito-700-italic.woff?inline";
import { listRows } from "../api/list";
import { segments } from "../api/morph/fragments";
import type { Typography } from "../api/style";
import { runPaint } from "../api/text-runs";
import { textRuns } from "../components/animation/text-runs";
import type { Item } from "../components/scene";
import { fontFace, naturalTextSize } from "../components/text-metrics";
import { alpha, ink } from "./pdf-overlay";

const sources = { regular, bold, italic, boldItalic };
type Face = Typography["face"];
const fonts = new Map<Face, Uint8Array>();
const coverage = new Map<Face, ReturnType<typeof fontkit.create>>();

export async function preparePdfText(layer: Item) {
  if (layer.content?.kind !== "text" || !layer.style) return false;
  const style = layer.style;
  const type = style.typography!;
  const faces = new Set([type.face,...(type.runs ?? []).map(run => runPaint(style,run.start).type.face)]);
  const markers = type.bullet && type.bullet !== "none" ? listRows(layer.content.text,type.bullet).map(row => row.marker).join("") : "";
  for (const face of faces) {
    if (!fonts.has(face)) {
      const bytes = Uint8Array.from(atob(sources[face].split(",")[1]), c => c.charCodeAt(0));
      fonts.set(face,bytes);
      coverage.set(face,fontkit.create(bytes));
    }
    const file = coverage.get(face)!;
    for (const ch of layer.content.text + markers) {
      if (!/\s/u.test(ch) && !file.hasGlyphForCodePoint(ch.codePointAt(0)!)) return false;
    }
  }
  await Promise.all(Array.from(faces, face => {
    const css = fontFace({font:type.font,face});
    return document.fonts.load(`${css.fontStyle} ${css.fontWeight} 16px Carlito`);
  }));
  return true;
}

// A subset belongs to one output file. Placement comes from the same line
// breaks, rich runs and list markers used when animating the textbox.
export class PdfText {
  private readonly resources = new WeakMap<PDFPage, Map<Face,PDFName>>();
  private readonly faces = new Map<Face, PDFFont>();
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
    const resources = this.resources.get(page) ?? new Map<Face,PDFName>();
    this.resources.set(page,resources);
    for (const part of fragments) for (const run of [...part.markers,...part.runs]) {
      if (!run.opacity) continue;
      const { type, fill } = runPaint(style,run.offset);
      const { face, size } = type;
      let font = this.faces.get(face);
      if (!font) {
        font = await this.doc.embedFont(fonts.get(face)!, {subset:true,features:{liga:false,clig:false}});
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
      const opacity = alpha(fill)*run.opacity*(layer.opacity ?? 1);
      page.pushOperators(pushGraphicsState());
      if (opacity < 1) {
        const state = this.doc.context.obj({Type:"ExtGState",ca:opacity});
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
      page.pushOperators(beginText(), setFillingColor(color), setFontAndSize(resources.get(face)!, size),
        setTextMatrix(1,0,0,1,x,y), PDFOperator.of("TJ",[this.doc.context.obj(glyphs)]), endText());
      page.pushOperators(popGraphicsState());
      // Keep decorations in the same local coordinates as the selectable glyphs.
      if (!run.marker && (type.underline || type.strikethrough)) {
        const metrics = coverage.get(face)!;
        const unit = size / metrics.unitsPerEm;
        const paint = { x, width: run.width, color, opacity, borderColor: color, borderWidth: 0, borderOpacity: 0 };
        if (type.underline) {
          const thickness = metrics.underlineThickness * unit;
          page.drawRectangle({ ...paint, y: y + metrics.underlinePosition * unit - thickness, height: thickness });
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
