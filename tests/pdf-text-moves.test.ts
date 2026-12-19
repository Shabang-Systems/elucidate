import { deflateSync } from "node:zlib";
import { expect, test } from "bun:test";
import { PDFDocument, PDFName, PDFObjectParser } from "../vendor/export/pdf-lib.mjs";
import { skipInlineImage } from "../src/player/pdf-inline-image";
import { editPageStream } from "../src/player/pdf-stream";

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
  const result = editPageStream(doc, 0, { moves: [shift, undefined] });
  expect(new TextDecoder().decode(result?.bytes)).toContain(`[250.0000000000] TJ 3.5000000000 Ts
 % TJ and (ignored)
${text}
[-250.0000000000] TJ 2.0000000000 Ts

0 -10 Td (other)Tj ET`);
  expect(editPageStream(doc, 0, { moves: [shift] })).toBeUndefined();
});

test("moving adjacent PDF words cancels each offset before the next word", async () => {
  const doc = await textDocument("BT /F1 16 Tf 2 Ts (one)Tj(two)Tj[(thr)20(ee)]TJ ET");
  const result = editPageStream(doc, 0, { moves: [shift, { ...shift, x: 8 }, undefined] });
  expect(new TextDecoder().decode(result?.bytes)).toContain(`(one)Tj
[-250.0000000000] TJ 2.0000000000 Ts

[-500.0000000000] TJ 3.5000000000 Ts
(two)Tj
[500.0000000000] TJ 2.0000000000 Ts
[(thr)20(ee)]TJ`);
});

test("quoted text applies spacing and breaks before the temporary offset", async () => {
  const doc = await textDocument(`BT /F1 16 Tf 2 Ts 20 TL (one)' 4 1 (two)" (three)Tj ET`);
  const bytes = editPageStream(doc, 0, { moves: [shift, shift, undefined] });
  const result = new TextDecoder().decode(bytes?.bytes).replace(/\s+/g, " ");
  expect(result).toContain("20 TL T* [250.0000000000] TJ 3.5000000000 Ts (one) Tj");
  expect(result).toContain("4 Tw 1 Tc T* [250.0000000000] TJ 3.5000000000 Ts (two) Tj");
  expect(result).toContain("2.0000000000 Ts (three)Tj ET");
});

test("unsafe move operands and malformed inline images require the normal renderer", async () => {
  for (const body of ["BT (one)Tj 1 (two)Tj ET", "BI /W 1 /H 1 ID abc EI BT (one)Tj (two)Tj ET"]) {
    const doc = await textDocument(body);
    expect(editPageStream(doc, 0, { moves: [shift, undefined] })).toBeUndefined();
    expect(editPageStream(doc, 0, { moves: [undefined, shift] })).toBeUndefined();
  }
  const doc = await textDocument("BT (one)Tj ET");
  for (const em of [0, NaN, 1e-30]) expect(editPageStream(doc, 0, { moves: [{ ...shift, em }] })).toBeUndefined();
});

test("inline pixels cannot introduce text operators or end the image early", async () => {
  const pixels = " EI BT (fake) Tj ET ";
  const image = `BI /W ${pixels.length} /H 1 /BPC 8 /CS /G ID ${pixels} EI`;
  const doc = await textDocument(`BT (first) Tj ET q ${image} Q BT (second) Tj ET`);
  const moved = editPageStream(doc, 0, { moves: [undefined, shift] });
  expect(new TextDecoder().decode(moved?.bytes)).toContain(`(first) Tj ET q ${image} Q BT
[250.0000000000] TJ 3.5000000000 Ts
 (second) Tj`);
});

test("inline image boundaries respect row padding, masks and outer filters", async () => {
  const doc = await PDFDocument.create();
  for (const body of [
    "/Width 1 /Height 2 /BitsPerComponent 2 /ColorSpace /DeviceGray ID ab",
    "/W 9 /H 2 /IM true ID\r\n ab ",
    "/W 1 /H 1 /CS /RGB /BPC 8 ID abc",
    "/W 1 /H 1 /F [/ASCII85Decode /FlateDecode] ID EI~>",
    "/W 1 /H 1 /F /AHx ID F0>",
    "/W 1 /H 1 /F /RL ID \x01\x80a\xffb\x80",
  ]) {
    const data = Uint8Array.from(body + "\nEI Q", c => c.charCodeAt(0));
    const parser = PDFObjectParser.forBytes(data, doc.context);
    expect(skipInlineImage(parser, data)).toBe(body.includes("/IM true") ? "stencil" : "image");
    expect(parser.bytes.offset()).toBe(data.length - 2);
  }
});

test("a Flate stencil leaves the next picture editable and embedded operators stay inside the image", async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([200, 100]);
  const pixels = " EI BT (fake) Tj ET ";
  const image = deflateSync(pixels, { level: 0 });
  const mask = deflateSync(new Uint8Array([0xaa]));
  const stream = Buffer.concat([
    Buffer.from("q BI /W 8 /H 1 /IM true /F /Fl ID "), mask,
    Buffer.from(" EI Q q BI /W " + pixels.length + " /H 1 /BPC 8 /CS /G /F [/FlateDecode] ID "),
    image, Buffer.from(" EI Q BT (title) Tj ET"),
  ]);
  page.node.set(PDFName.of("Contents"), doc.context.register(doc.context.flateStream(stream)));
  const move = "1 0 0 1 25 0 cm";
  const edited = editPageStream(doc, 0, { moves: [shift], images: [move], forms: [] });
  const bytes = Buffer.from(edited!.bytes);
  expect(bytes.includes(mask)).toBe(true);
  expect(bytes.includes(image)).toBe(true);
  expect(bytes.indexOf(move)).toBeGreaterThan(bytes.indexOf(mask));
  expect(bytes.indexOf(move)).toBeLessThan(bytes.indexOf(image));
  expect(bytes.toString()).toContain("3.5000000000 Ts\n (title) Tj");
});

test("truncated or corrupt Flate pixels cannot establish an inline image boundary", async () => {
  const doc = await PDFDocument.create();
  const complete = deflateSync("abc");
  const corrupt = Buffer.from(complete);
  corrupt[corrupt.length - 1] ^= 1;
  for (const pixels of [complete.subarray(0, -4), corrupt]) {
    const data = Buffer.concat([Buffer.from("/W 3 /H 1 /F /Fl ID "), pixels, Buffer.from(" EI Q")]);
    expect(skipInlineImage(PDFObjectParser.forBytes(data, doc.context), data)).toBe(false);
  }
});

test("inline JPEG edits ignore thumbnail endings, scan escapes and restart markers", async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([200, 100]);
  const thumbnail = Buffer.from("\xff\xd8\xff\xd9 EI BT (fake) Tj ET ", "latin1");
  // Exercise the marker grammar independently of the JPEG pixel decoder.
  const scan = Buffer.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 0, 0, 21, 0xff, 0, 0xd9, 0xff, 0xd2, 37]);
  const jpeg = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, thumbnail.length + 2]), thumbnail,
    scan, Buffer.from([0xff, 0xff, 0xc4, 0, 4, 0xff, 0xd9]), scan, Buffer.from([0xff, 0xd9]),
  ]);
  for (const filter of ["/DCT", "[/DCTDecode]"]) {
    const stream = Buffer.concat([
      Buffer.from("q BI /W 8 /H 8 /CS /G /BPC 8 /F " + filter + " ID "), jpeg,
      Buffer.from(" EI Q BT (caption) Tj ET"),
    ]);
    page.node.set(PDFName.of("Contents"), doc.context.register(doc.context.flateStream(stream)));
    const move = "1 0 0 1 25 0 cm";
    const patch = editPageStream(doc, 0, { moves: [shift], images: [move], forms: [] });
    const result = Buffer.from(patch!.bytes);
    expect(result.includes(jpeg)).toBe(true);
    expect(result.indexOf(move)).toBeGreaterThanOrEqual(0);
    expect(result.indexOf(move)).toBeLessThan(result.indexOf(jpeg));
    expect(result.toString()).toContain("3.5000000000 Ts\n (caption) Tj");
  }
});

test("missing JPEG scans and malformed segment lengths cannot delimit inline pixels", async () => {
  const doc = await PDFDocument.create();
  for (const markers of [
    [0xff, 0xd9],
    [0xff, 0xe1, 0, 1, 0xff, 0xd9],
    [0xff, 0xe1, 0xff, 0xff, 0xff, 0xd9],
    [0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 25, 0xff, 0, 0xd9],
  ]) {
    const data = Buffer.concat([
      Buffer.from("/F /DCT ID "), Buffer.from([0xff, 0xd8, ...markers]), Buffer.from(" EI Q"),
    ]);
    expect(skipInlineImage(PDFObjectParser.forBytes(data, doc.context), data)).toBe(false);
  }
});
