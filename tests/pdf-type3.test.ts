import { expect, test } from "bun:test";
import { PDFDocument, PDFName } from "../vendor/export/pdf-lib.mjs";
import { getDocument, GlobalWorkerOptions, OPS } from "../vendor/pdfjs/pdf.min.mjs";

test("an unnamed Type 3 descriptor keeps both drawn glyphs and width-only search glyphs", async () => {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([120, 80]);
  const ctx = pdf.context;
  const font = ctx.obj({
    Type: "Font", Subtype: "Type3", FontBBox: [0, 0, 500, 700],
    FontDescriptor: { Type: "FontDescriptor", Flags: 4 },
    FontMatrix: [0.001, 0, 0, 0.001, 0, 0],
    FirstChar: 65, LastChar: 66, Widths: [500, 500],
    Encoding: { Type: "Encoding", Differences: [65, "A", "B"] },
    CharProcs: {
      A: ctx.register(ctx.stream("500 0 0 0 500 700 d1 0 0 500 700 re f")),
      B: ctx.register(ctx.stream("500 0 0 0 500 700 d1")),
    },
  });
  page.node.set(PDFName.of("Resources"), ctx.obj({ Font: { F1: ctx.register(font) } }));
  page.node.addContentStream(ctx.register(ctx.stream("BT /F1 20 Tf (AB) Tj ET")));
  const previous = GlobalWorkerOptions.workerSrc;
  GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).pathname;
  const task = getDocument({ data: await pdf.save(), disableFontFace: true, stopAtErrors: true });
  try {
    const source = await (await task.promise).getPage(1);
    const { fnArray, argsArray } = await source.getOperatorList({ annotationMode: 0 });
    const id = argsArray[fnArray.indexOf(OPS.setFont)][0];
    const { charProcOperatorList: glyphs } = source.commonObjs.get(id);
    expect(glyphs.A.fnArray).toContain(OPS.constructPath);
    expect(glyphs.B.fnArray).toEqual([OPS.setCharWidthAndBounds]);
  } finally {
    GlobalWorkerOptions.workerSrc = previous;
    await task.destroy();
  }
});
