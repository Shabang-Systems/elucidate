import { decodePDFRawStream, mergeUint8Arrays, PDFArray, PDFDocument, PDFObjectParser, PDFRawStream } from "../../vendor/export/pdf-lib.mjs";
import { readAsset } from "../api/media/assets";
import type { pdfPages } from "../api/media/pdf";
import type { Item } from "../components/scene";
import { sourcePage } from "./pdf-overlay";

type Move = { x: number; y: number };
type Sources = Awaited<ReturnType<typeof pdfPages>>;
const originals = new WeakMap<Sources, Promise<PDFDocument>>();

function lineMove(x: number, y: number) {
  return new TextEncoder().encode(`\n${x.toFixed(10)} ${y.toFixed(10)} Td\n`);
}

// Only move runs with an independent line position. Td resets the running
// advance, so a neighboring Tj sharing that advance would also be displaced.
export function moveTextStream(doc: PDFDocument, page: number, moves: (Move | undefined)[]) {
  const contents = doc.getPages()[page].node.Contents();
  const streams = contents instanceof PDFArray
    ? Array.from({ length: contents.size() }, (_, i) => contents.lookup(i)) : [contents];
  const parts: Uint8Array[] = [];
  let paint = 0, positioned = false, moved = false;
  for (const stream of streams) {
    if (!(stream instanceof PDFRawStream)) return;
    const data = decodePDFRawStream(stream).decode();
    const parser = PDFObjectParser.forBytes(data, doc.context);
    const { bytes } = parser;
    let copied = 0, operand = 0, hasOperand = false;
    while (!bytes.done()) {
      parser.skipWhitespaceAndComments();
      if (bytes.done()) break;
      if (!/[a-zA-Z*'"]/.test(String.fromCharCode(bytes.peek()))) {
        // Names, arrays, comments and escaped strings may contain operator text.
        parser.parseObject();
        hasOperand = true;
        continue;
      }
      let op = "";
      while (!bytes.done() && /[a-zA-Z0-9*'"]/.test(String.fromCharCode(bytes.peek())))
        op += String.fromCharCode(bytes.next());
      if (op === "BI" || op === "'" || op === '"') return;
      if (["BT", "ET", "Tm", "Td", "TD", "T*"].includes(op)) {
        positioned = op !== "ET";
        moved = false;
      }
      if (op === "Tj" || op === "TJ") {
        const move = moves[paint++];
        if (!hasOperand || moved || (move && !positioned)) return;
        positioned = false;
        if (move) {
          const { x, y } = move;
          const end = bytes.offset();
          parts.push(data.subarray(copied, operand), lineMove(x, y),
            data.subarray(operand, end), lineMove(-x, -y));
          copied = end;
          moved = true;
        }
      }
      hasOperand = false;
      operand = bytes.offset();
    }
    if (hasOperand) return;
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
    const { index, inverse } = paint;
    const item = items[index + 1], ref = layout.items[index];
    const x = slide.x + ref.x, y = slide.y + ref.y;
    const dx = item.x - x, dy = item.y - y;
    if (Math.abs(dx) + Math.abs(dy) < .001) return;
    const local = inverse.transformPoint({ x: dx, y: dy, w: 0 });
    if (!Number.isFinite(local.x + local.y)) return;
    original[index + 1] = { ...item, x, y };
    return local;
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
