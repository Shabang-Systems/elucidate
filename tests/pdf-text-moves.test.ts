import { expect, test } from "bun:test";
import { PDFDocument, PDFName } from "../vendor/export/pdf-lib.mjs";
import { moveTextStream } from "../src/player/pdf-text-moves";

const shift = { x: -4, y: 1.5 };

test("PDF text moves preserve string bytes, kerning and the next line position", async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([200, 100]);
  const text = String.raw`[(literal \(Tj\)) 20 <FF>]TJ`;
  const body = `BT 10 20 Td % TJ and (ignored)
${text}
0 -10 Td (other)Tj ET`;
  const stream = doc.context.flateStream(new TextEncoder().encode(body));
  page.node.set(PDFName.of("Contents"), doc.context.register(stream));
  const result = moveTextStream(doc, 0, [shift, undefined]);
  expect(new TextDecoder().decode(result)).toContain(`-4.0000000000 1.5000000000 Td
 % TJ and (ignored)
${text}
4.0000000000 -1.5000000000 Td

0 -10 Td (other)Tj ET`);
  expect(moveTextStream(doc, 0, [shift])).toBeUndefined();
});

test("dependent advances and inline image data require the normal renderer", async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([200, 100]);
  for (const body of ["BT (one)Tj (two)Tj ET", "BI /W 1 /H 1 ID abc EI BT (one)Tj (two)Tj ET"]) {
    const stream = doc.context.flateStream(new TextEncoder().encode(body));
    page.node.set(PDFName.of("Contents"), doc.context.register(stream));
    expect(moveTextStream(doc, 0, [shift, undefined])).toBeUndefined();
    expect(moveTextStream(doc, 0, [undefined, shift])).toBeUndefined();
  }
});
