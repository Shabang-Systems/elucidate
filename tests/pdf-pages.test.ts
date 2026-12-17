import { expect, test } from "bun:test";
import { PDFDocument, PDFName } from "../vendor/export/pdf-lib.mjs";
import { saveAsset } from "../src/api/media/assets";
import { exportPdf } from "../src/player/pdf-pages";

test("only the complete source can reuse the original PDF catalog and byte stream", async () => {
  const original = await PDFDocument.create();
  original.addPage([100, 200]);
  original.addPage([200, 100]);
  const name = PDFName.of("PageLayout");
  original.catalog.set(name, PDFName.of("TwoPageLeft"));
  const bytes = await original.save();
  const pdf = await saveAsset(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
  const pages = [1, 2].map(pdfPage => ({ pdf, pdfPage, pageCount: 2 }));
  expect(await exportPdf(pages)).toEqual(bytes);
  for (const subset of [pages.slice(0, 1), pages.slice().reverse(), [pages[0], pages[0]]]) {
    const result = await exportPdf(subset);
    const copy = await PDFDocument.load(new Uint8Array(result).buffer);
    expect(copy.catalog.get(name)).toBeUndefined();
    expect(copy.getPageCount()).toBe(subset.length);
  }
});
