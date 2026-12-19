import { skipInlineImage } from "./pdf-inline-image";
import { decodePDFRawStream, mergeUint8Arrays, PDFArray, PDFDict, PDFName, PDFDocument, PDFObjectParser, PDFRawStream } from "../../vendor/export/pdf-lib.mjs";

type Move = { x: number; y: number; em: number; rise: number };
const encoder = new TextEncoder();

// TJ advances in negative thousandths of the horizontally scaled em.
// Ts sets an absolute rise. Undo both without resetting the line matrix.
function textOffset(advance: number, rise: number) {
  return encoder.encode(`\n[${advance.toFixed(10)}] TJ ${rise.toFixed(10)} Ts\n`);
}

// Read the operands as PDF objects so embedded operator names in strings,
// comments and inline pixels never count as another placement.
function readCommand(parser: PDFObjectParser, data: Uint8Array) {
  const { bytes } = parser;
  const ends: number[] = [];
  let name: PDFName | undefined;
  while (!bytes.done() && !/[a-zA-Z*'"]/.test(String.fromCharCode(bytes.peek()))) {
    const value = parser.parseObject();
    name = value instanceof PDFName ? value : undefined;
    ends.push(bytes.offset());
    parser.skipWhitespaceAndComments();
  }
  const operator = bytes.offset();
  let op = "";
  while (!bytes.done() && /[a-zA-Z0-9*'"]/.test(String.fromCharCode(bytes.peek())))
    op += String.fromCharCode(bytes.next());
  if (!op || (op === "BI" && ends.length)) return;
  const inline = op === "BI" ? skipInlineImage(parser, data) : undefined;
  if (inline === false) return;
  return { op, operator, ends, name, inline };
}

export type StreamEdits = {
  moves: (Move | undefined)[];
  images?: (string | undefined)[];
  forms?: (StreamEdits | undefined)[];
};
export type FormEdit = { source: PDFName; target: PDFName; bytes: Uint8Array; forms: FormEdit[] };

export function editPageStream(doc: PDFDocument, page: number, edits: StreamEdits) {
  const node = doc.getPages()[page].node;
  const contents = node.Contents();
  const streams = contents instanceof PDFArray
    ? Array.from({ length: contents.size() }, (_, i) => contents.lookup(i)) : [contents];
  return editStream(doc, streams, node.Resources(), edits);
}

function editStream(doc: PDFDocument, streams: unknown[], scope: PDFDict | undefined,
  edits: StreamEdits): { bytes: Uint8Array; forms: FormEdit[] } | undefined {
  const { moves, images } = edits;
  const resources = images && scope?.lookup(PDFName.of("XObject"));
  const forms: FormEdit[] = [];
  let form = 0;
  const parts: Uint8Array[] = [];
  let paint = 0, picture = 0;
  for (const stream of streams) {
    if (!(stream instanceof PDFRawStream)) return;
    const data = decodePDFRawStream(stream).decode();
    const parser = PDFObjectParser.forBytes(data, doc.context);
    const { bytes } = parser;
    let copied = 0, operand = 0;
    while (!bytes.done()) {
      parser.skipWhitespaceAndComments();
      if (bytes.done()) break;
      const command = readCommand(parser, data);
      if (!command) return;
      const { op, operator, ends, name } = command;
      if (images && (op === "Do" || op === "BI")) {
        // Form streams and stencil paints are separate from the image
        // placements recorded by the page decoder.
        let image = command.inline === "image";
        if (op === "Do") {
          if (ends.length !== 1 || !name || !(resources instanceof PDFDict)) return;
          const object = resources.lookup(name);
          if (!(object instanceof PDFRawStream)) return;
          const subtype = object.dict.lookup(PDFName.of("Subtype"))?.toString();
          if (subtype === "/Form") {
            const child = edits.forms?.[form++];
            if (child) {
              const local = object.dict.lookup(PDFName.of("Resources"));
              const patch = editStream(doc, [object], local instanceof PDFDict ? local : scope, child);
              if (!patch) return;
              const target = PDFName.of("Elucidate" + crypto.randomUUID());
              forms.push({ source: name, target, ...patch });
              parts.push(data.subarray(copied, operand), encoder.encode("\n" + target + " Do\n"));
              copied = bytes.offset();
            }
          }
          image = subtype === "/Image" &&
            object.dict.lookup(PDFName.of("ImageMask"))?.toString() !== "true";
        }
        const edit = image && images[picture++];
        if (edit) {
          parts.push(data.subarray(copied, operand), encoder.encode("\nq "+edit+"\n"),
            data.subarray(operand, bytes.offset()), encoder.encode("\nQ\n"));
          copied = bytes.offset();
        }
      }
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
      operand = bytes.offset();
    }
    parts.push(data.subarray(copied), Uint8Array.of(10));
  }
  if (paint !== moves.length) return;
  if (images && (picture !== images.length || form !== edits.forms?.length)) return;
  return { bytes: mergeUint8Arrays(parts), forms };
}
