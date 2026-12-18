import { expect, test } from "bun:test";
import { PDFDocument, PDFName } from "../vendor/export/pdf-lib.mjs";
import { moveTextStream } from "../src/player/pdf-text-moves";

const shift = { x: -4, y: 1.5, em: 16, rise: 2 };

async function textDocument(body: string) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([200, 100]);
  const stream = doc.context.flateStream(new TextEncoder().encode(body));
  page.node.set(PDFName.of("Contents"), doc.context.register(stream));
  return doc;
}

test("PDF text moves preserve string bytes, kerning and the next line position", async () => {
  const text = String.raw`[(literal \(Tj\)) 20 <FF>]TJ`;
  const doc = await textDocument(`BT /F1 20 Tf 80 Tz 2 Ts 10 20 Td % TJ and (ignored)
${text}
0 -10 Td (other)Tj ET`);
  const result = moveTextStream(doc, 0, [shift, undefined]);
  expect(new TextDecoder().decode(result)).toContain(`[250.0000000000] TJ 3.5000000000 Ts
 % TJ and (ignored)
${text}
[-250.0000000000] TJ 2.0000000000 Ts

0 -10 Td (other)Tj ET`);
  expect(moveTextStream(doc, 0, [shift])).toBeUndefined();
});

test("moving adjacent PDF words cancels each offset before the next word", async () => {
  const doc = await textDocument("BT /F1 16 Tf 2 Ts (one)Tj(two)Tj[(thr)20(ee)]TJ ET");
  const result = moveTextStream(doc, 0, [shift, { ...shift, x: 8 }, undefined]);
  expect(new TextDecoder().decode(result)).toContain(`(one)Tj
[-250.0000000000] TJ 2.0000000000 Ts

[-500.0000000000] TJ 3.5000000000 Ts
(two)Tj
[500.0000000000] TJ 2.0000000000 Ts
[(thr)20(ee)]TJ`);
});

test("quoted text applies spacing and breaks before the temporary offset", async () => {
  const doc = await textDocument(`BT /F1 16 Tf 2 Ts 20 TL (one)' 4 1 (two)" (three)Tj ET`);
  const bytes = moveTextStream(doc, 0, [shift, shift, undefined]);
  const result = new TextDecoder().decode(bytes).replace(/\s+/g, " ");
  expect(result).toContain("20 TL T* [250.0000000000] TJ 3.5000000000 Ts (one) Tj");
  expect(result).toContain("4 Tw 1 Tc T* [250.0000000000] TJ 3.5000000000 Ts (two) Tj");
  expect(result).toContain("2.0000000000 Ts (three)Tj ET");
});

test("unsafe move operands and inline image data require the normal renderer", async () => {
  for (const body of ["BT (one)Tj 1 (two)Tj ET", "BI /W 1 /H 1 ID abc EI BT (one)Tj (two)Tj ET"]) {
    const doc = await textDocument(body);
    expect(moveTextStream(doc, 0, [shift, undefined])).toBeUndefined();
    expect(moveTextStream(doc, 0, [undefined, shift])).toBeUndefined();
  }
  const doc = await textDocument("BT (one)Tj ET");
  for (const em of [0, NaN, 1e-30]) expect(moveTextStream(doc, 0, [{ ...shift, em }])).toBeUndefined();
});
