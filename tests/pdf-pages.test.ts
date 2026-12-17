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

import { sourcePage, vectorOverlay } from "../src/player/pdf-overlay";
import type { Item } from "../src/components/scene";

test("an added vector forces composition and never returns the unchanged original", async () => {
  const original = await PDFDocument.create();
  original.addPage([120, 120]);
  const bytes = await original.save();
  const pdf = await saveAsset(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
  const layer: Item = { kind: "object", id: "new", x: 10, y: 12, width: 20, height: 40, content: { kind: "rectangle" } };
  expect(vectorOverlay(layer)).toBe(true);
  expect(vectorOverlay({ ...layer, rotation: 30 })).toBe(false);
  expect(sourcePage([layer], [])).toBeUndefined();
  const mixed = await exportPdf([{ pdf, pdfPage: 1, pageCount: 1,
    overlay: { matrix: [1, 0, 0, 1, 0, 0], width: 120, height: 120, layers: [layer] } }]);
  expect(mixed).not.toEqual(bytes);
  const copy = await PDFDocument.load(new Uint8Array(mixed).buffer);
  expect(copy.getPageCount()).toBe(1);
});
