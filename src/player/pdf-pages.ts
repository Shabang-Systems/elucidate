import { PDFDocument, PDFObjectCopier, PDFName } from "../../vendor/export/pdf-lib.mjs";
import { drawOverlay, type Overlay, type SourcePage } from "./pdf-overlay";
import { readAsset } from "../api/media/assets";

type Page = SourcePage |
  { pdf?: undefined; data: string; width: number; height: number } |
  { pdf?: undefined; data?: undefined };

export async function exportPdf(pages: AsyncIterable<Page> | Iterable<Page>) {
  const doc = await PDFDocument.create();
  // Copy each source in a single batch so shared fonts and images stay
  // shared. Insert in final page order after streaming the raster pages.
  const sources = new Map<string, { index: number; at: number; overlay?: Overlay }[]>();
  let at = 0, sourcePages = 0;
  for await (const page of pages) {
    if (page.pdf !== undefined) {
      sourcePages = page.pageCount;
      const batch = sources.get(page.pdf) ?? [];
      batch.push({ index: page.pdfPage - 1, at: at++, overlay: page.overlay });
      sources.set(page.pdf, batch);
      continue;
    }
    at++;
    if (!page.data) throw new Error("empty_page");
    const art = await doc.embedPng(page.data);
    const {width,height} = page;
    doc.addPage([width,height]).drawImage(art, {width,height});
  }
  const originals = [];
  for (const [path, batch] of sources) {
    const bytes = await (await readAsset(path)).arrayBuffer();
    // Copying page trees drops catalog-level output intents, optional
    // content and metadata. Only reuse a complete, ordered source.
    if (sourcePages === at && batch.length === at && batch.every((page, i) => page.index === i && !page.overlay)) {
      return new Uint8Array(bytes);
    }
    const original = await PDFDocument.load(bytes);
    // A print profile applies to the entire document. Keep it for a
    // single source, without carrying deleted pages or their metadata.
    if (sources.size === 1) {
      const key = PDFName.of("OutputIntents");
      const intents = original.catalog.get(key);
      if (intents) doc.catalog.set(key, PDFObjectCopier.for(original.context, doc.context).copy(intents));
    }
    const copies = await doc.copyPages(original, batch.map(page => page.index));
    for (const [i, copy] of copies.entries()) {
      const { at, overlay } = batch[i];
      if (overlay) drawOverlay(copy, overlay, overlay.data ? await doc.embedPng(overlay.data) : undefined);
      originals.push({ at, copy });
    }
  }
  for (const { at, copy } of originals.sort((a, b) => a.at - b.at)) doc.insertPage(at, copy);
  return doc.save();
}
