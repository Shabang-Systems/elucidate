import { PdfArtwork } from "./pdf-artwork";
import type { Batch } from "./pdf-batches";
import { PDFDocument, PDFObjectCopier, PDFName, concatTransformationMatrix, popGraphicsState, pushGraphicsState } from "../../vendor/export/pdf-lib.mjs";
import type { Overlay, SourcePage } from "./pdf-overlay";
import { readAsset } from "../api/media/assets";

type Page = SourcePage |
  { pdf?: undefined; width: number; height: number; batches: Batch[] } |
  { pdf?: undefined; data: string; width: number; height: number } |
  { pdf?: undefined; data?: undefined };

export async function exportPdf(pages: AsyncIterable<Page> | Iterable<Page>) {
  const doc = await PDFDocument.create();
  // Copy each source in a single batch so shared fonts and images stay
  // shared. Insert in final page order after streaming the raster pages.
  const sources = new Map<string, { index: number; at: number; contents?: Uint8Array; overlay?: Overlay }[]>();
  const artwork = new PdfArtwork(doc);
  let at = 0, sourcePages = 0;
  for await (const page of pages) {
    if (page.pdf !== undefined) {
      sourcePages = page.pageCount;
      const batch = sources.get(page.pdf) ?? [];
      batch.push({ index: page.pdfPage - 1, at: at++, contents: page.contents, overlay: page.overlay });
      sources.set(page.pdf, batch);
      continue;
    }
    at++;
    if ("batches" in page) {
      const target = doc.addPage([page.width,page.height]);
      for (const batch of page.batches) await artwork.draw(target,batch);
    } else {
      if (!page.data) throw new Error("empty_page");
      const {width,height,data} = page;
      const target = doc.addPage([width,height]);
      await artwork.draw(target, { mode:"snapshot", data, bounds:{x:0,y:0,width,height} });
    }
  }
  const originals = [];
  for (const [path, batch] of sources) {
    const bytes = await (await readAsset(path)).arrayBuffer();
    // Copying page trees drops catalog-level output intents, optional
    // content and metadata. Only reuse a complete, ordered source.
    if (sourcePages === at && batch.length === at && batch.every((page, i) => page.index === i && !page.contents && !page.overlay)) {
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
      const { at, overlay, contents } = batch[i];
      if (contents) copy.node.set(PDFName.of("Contents"), doc.context.register(doc.context.flateStream(contents)));
      if (overlay) {
        // The inverse viewport handles crop offsets, rotation and UserUnit
        // for every added layer without transforming the source streams.
        copy.pushOperators(pushGraphicsState(), concatTransformationMatrix(...overlay.matrix));
        for (const batch of overlay.batches) await artwork.draw(copy, batch);
        copy.pushOperators(popGraphicsState());
      }
      originals.push({ at, copy });
    }
  }
  for (const { at, copy } of originals.sort((a, b) => a.at - b.at)) doc.insertPage(at, copy);
  return doc.save();
}
