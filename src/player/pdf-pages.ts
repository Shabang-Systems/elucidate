import { copyCatalogEntry } from "./pdf-catalog";
import { PdfArtwork } from "./pdf-artwork";
import type { Batch } from "./pdf-batches";
import { PDFArray, PDFDocument, PDFObjectCopier, PDFName, PDFPage, clip, rectangle, endPath, drawObject, concatTransformationMatrix, popGraphicsState, pushGraphicsState } from "../../vendor/export/pdf-lib.mjs";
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
    // Copying page trees drops catalog-level output intents, optional
    // content and metadata. Only reuse a complete, ordered source.
    if (sourcePages === at && batch.length === at && batch.every((page, i) => page.index === i && !page.contents && !page.overlay)) {
      return new Uint8Array(await (await readAsset(path)).arrayBuffer());
    }
    const prepared = batch.find(p => p.overlay?.annotations)?.overlay?.annotations;
    const original = prepared?.document ?? await PDFDocument.load(await (await readAsset(path)).arrayBuffer());
    // The layer catalog and page resources must point to the same copied groups.
    const copier = PDFObjectCopier.for(original.context, doc.context);
    copyCatalogEntry(doc, original, copier, "OCProperties");
    if (sources.size === 1) copyCatalogEntry(doc, original, copier, "OutputIntents");
    const pages = original.getPages();
    for (const { at, overlay, contents, index } of batch) {
      const node = copier.copy(pages[index].node);
      const copy = PDFPage.of(node, doc.context.register(node), doc);
      if (contents) copy.node.set(PDFName.of("Contents"), doc.context.register(doc.context.flateStream(contents)));
      if (overlay) {
        // Builds can share source streams, but appending operators must
        // change only this page's list of streams.
        const streams = copy.node.Contents();
        if (streams instanceof PDFArray) copy.node.set(PDFName.of("Contents"), doc.context.obj(streams.asArray()));
        // Annotations normally paint above all page content. Move their
        // visible forms into the page before drawing the new layers.
        if (overlay.annotations) {
          copy.node.set(PDFName.of("Annots"), doc.context.obj(overlay.annotations.remaining.map(ref => copier.copy(ref))));
          for (const { stream, rect: [x, y, right, top], fit } of overlay.annotations.forms) {
            const name = copy.node.newXObject("Appearance", doc.context.register(copier.copy(stream)));
            copy.pushOperators(pushGraphicsState(), rectangle(x, y, right - x, top - y), clip(), endPath(),
              concatTransformationMatrix(...fit), drawObject(name), popGraphicsState());
          }
        }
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
