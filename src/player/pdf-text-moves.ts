import { skipInlineImage } from "./pdf-inline-image";
import { decodePDFRawStream, mergeUint8Arrays, PDFArray, PDFDocument, PDFObjectParser, PDFRawStream } from "../../vendor/export/pdf-lib.mjs";
import { readAsset } from "../api/media/assets";
import type { pdfPages } from "../api/media/pdf";
import type { Item } from "../components/scene";
import { sourcePage } from "./pdf-overlay";

type Move = { x: number; y: number; em: number; rise: number };
type Sources = Awaited<ReturnType<typeof pdfPages>>;
const encoder = new TextEncoder();
const originals = new WeakMap<Sources, Promise<PDFDocument>>();

// TJ advances in negative thousandths of the horizontally scaled em.
// Ts sets an absolute rise. Undo both without resetting the line matrix.
function textOffset(advance: number, rise: number) {
  return encoder.encode(`\n[${advance.toFixed(10)}] TJ ${rise.toFixed(10)} Ts\n`);
}

export function moveTextStream(doc: PDFDocument, page: number, moves: (Move | undefined)[]) {
  const contents = doc.getPages()[page].node.Contents();
  const streams = contents instanceof PDFArray
    ? Array.from({ length: contents.size() }, (_, i) => contents.lookup(i)) : [contents];
  const parts: Uint8Array[] = [];
  let paint = 0;
  for (const stream of streams) {
    if (!(stream instanceof PDFRawStream)) return;
    const data = decodePDFRawStream(stream).decode();
    const parser = PDFObjectParser.forBytes(data, doc.context);
    const { bytes } = parser;
    let copied = 0, operand = 0;
    const ends: number[] = [];
    while (!bytes.done()) {
      parser.skipWhitespaceAndComments();
      if (bytes.done()) break;
      if (!/[a-zA-Z*'"]/.test(String.fromCharCode(bytes.peek()))) {
        // Names, arrays, comments and escaped strings may contain operator text.
        parser.parseObject();
        ends.push(bytes.offset());
        continue;
      }
      const operator = bytes.offset();
      let op = "";
      while (!bytes.done() && /[a-zA-Z0-9*'"]/.test(String.fromCharCode(bytes.peek())))
        op += String.fromCharCode(bytes.next());
      if (op === "BI" && (ends.length || !skipInlineImage(parser, data))) return;
      const nextLine = op === "'" || op === '"';
      if (op === "Tj" || op === "TJ" || nextLine) {
        const move = moves[paint++];
        if (ends.length !== (op === '"' ? 3 : 1)) return;
        if (move) {
          const { x, y, em, rise } = move;
          const adjust = -1000 * x / em;
          // PDF numbers cannot use exponential notation.
          if (!(Math.max(Math.abs(adjust), Math.abs(rise), Math.abs(rise + y)) < 1e21)) return;
          const end = bytes.offset();
          parts.push(data.subarray(copied, operand));
          // Quote operators reset the advance. Expand them so the offset
          // follows the line break and any word and character spacing.
          if (op === '"') {
            parts.push(data.subarray(operand, ends[0]), encoder.encode(" Tw "),
              data.subarray(ends[0], ends[1]), encoder.encode(" Tc "));
            operand = ends[1];
          }
          if (nextLine) parts.push(encoder.encode(" T* "));
          parts.push(textOffset(adjust, rise + y), data.subarray(operand, operator),
            nextLine ? encoder.encode(" Tj") : data.subarray(operator, end), textOffset(-adjust, rise));
          copied = end;
        }
      }
      ends.length = 0;
      operand = bytes.offset();
    }
    if (ends.length) return;
    parts.push(data.subarray(copied), Uint8Array.of(10));
  }
  return paint === moves.length ? mergeUint8Arrays(parts) : undefined;
}

export async function translatedPage(items: Item[], sources: Sources) {
  const [slide, first] = items;
  if (!first?.pdf) return;
  const page = (first.pdfPage ?? 1) - 1;
  const layout = sources[page]?.layout;
  if (!layout || items.length <= layout.items.length) return;
  const original = items.slice();
  const moves = layout.textPaints.map(paint => {
    if (!paint) return;
    const { index, inverse, em, rise } = paint;
    const item = items[index + 1], ref = layout.items[index];
    const x = slide.x + ref.x, y = slide.y + ref.y;
    const dx = item.x - x, dy = item.y - y;
    if (Math.abs(dx) + Math.abs(dy) < .001) return;
    const local = inverse.transformPoint({ x: dx, y: dy, w: 0 });
    if (!Number.isFinite(local.x + local.y)) return;
    original[index + 1] = { ...item, x, y };
    return { x: local.x, y: local.y, em, rise };
  });
  if (!moves.some(Boolean)) return;
  // Put only the candidate positions back and recheck every other property.
  const base = sourcePage(original, sources);
  if (!base) return;
  try {
    let document = originals.get(sources);
    if (!document) {
      document = readAsset(first.pdf).then(file => file.arrayBuffer()).then(bytes => PDFDocument.load(bytes));
      originals.set(sources, document);
    }
    const contents = moveTextStream(await document, page, moves);
    if (contents) return { ...base, contents };
  } catch {
    // Unsupported streams still render through the ordinary artwork exporter.
    originals.delete(sources);
  }
}
