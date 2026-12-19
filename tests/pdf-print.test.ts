import { expect, test } from "bun:test";
import { PDFDocument, PDFName } from "../vendor/export/pdf-lib.mjs";
import { getDocument, GlobalWorkerOptions, OPS } from "../vendor/pdfjs/pdf.min.mjs";
import { PrintTransform } from "../vendor/pdfjs/qcms/print.mjs";

// A small ICC v2 output profile. Identity input and output curves around a
// two-point CMYK → Lab table whose lightness depends only on the black ink.
const profile = Buffer.alloc(144 + 48 + 4 * 256 + 16 * 3 + 3 * 256);
profile.writeUInt32BE(profile.length);
profile.writeUInt32BE(0x02100000, 8);
profile.write("prtrCMYKLab ", 12);
profile.write("acsp", 36);
profile.writeUInt32BE(1, 128);
profile.write("A2B0", 132);
profile.writeUInt32BE(144, 136);
profile.writeUInt32BE(profile.length - 144, 140);
profile.write("mft1", 144);
profile.set([4, 3, 2], 152);
for (let i = 0; i < 3; i++) profile.writeUInt32BE(65536, 156 + i * 16);
for (let i = 0; i < 256; i++) {
  for (let j = 0; j < 4; j++) profile[192 + j * 256 + i] = i;
  for (let j = 0; j < 3; j++) profile[1264 + j * 256 + i] = i;
}
for (let i = 0; i < 16; i++) profile.set([i % 2 ? 48 : 255, 128, 128], 1216 + 3 * i);

test("CMYK scanlines preserve alpha and offsets across conversion chunks", () => {
  const ink = new PrintTransform(profile);
  const src = new Uint16Array(4 * 16386);
  src[src.length - 1] = 65535;
  const dest = new Uint8Array(src.length).fill(17);
  ink.getRgbBuffer(src, 4, 16385, dest, 4, 16, 1);
  expect([...dest.slice(0, 8)]).toEqual([17, 17, 17, 17, 255, 255, 255, 17]);
  expect([...dest.slice(-4)]).toEqual([46, 46, 46, 17]);
});

test("PDF/X uses the document profile for black ink and grayscale without affecting the next PDF", async () => {
  const previous = GlobalWorkerOptions.workerSrc;
  GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).pathname;
  try {
    for (const print of [true, false]) {
      const pdf = await PDFDocument.create();
      const ctx = pdf.context;
      if (print) pdf.catalog.set(PDFName.of("OutputIntents"), ctx.obj([{
        S: "GTS_PDFX", DestOutputProfile: ctx.register(ctx.stream(profile, { N: 4 })),
      }]));
      const page = pdf.addPage([20, 10]);
      page.node.addContentStream(ctx.register(ctx.stream("0 0 0 1 k 0 0 10 10 re f 0 g 10 0 10 10 re f")));
      const task = getDocument({ data: await pdf.save(), disableFontFace: true, stopAtErrors: true });
      try {
        const source = await (await task.promise).getPage(1);
        const list = await source.getOperatorList({ annotationMode: 0 });
        const fills = list.argsArray.filter((_, i) => list.fnArray[i] === OPS.setFillRGBColor);
        expect(fills.map(rgb => Array.from(rgb))).toEqual(print
          ? [[46, 46, 46], [46, 46, 46]] : [[44, 46, 53], [0, 0, 0]]);
      } finally { await task.destroy(); }
    }
  } finally { GlobalWorkerOptions.workerSrc = previous; }
});
