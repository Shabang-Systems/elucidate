import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef } from "../../vendor/export/pdf-lib.mjs";
import { readAsset } from "../api/media/assets";
import type { Appearance, pdfPages } from "../api/media/pdf";

export type PdfSources = Awaited<ReturnType<typeof pdfPages>>;
const originals = new WeakMap<PdfSources, Promise<PDFDocument>>();

// Use the same source context for stream edits and copied form resources.
export function originalPdf(sources: PdfSources, pdf: string) {
  let original = originals.get(sources);
  if (!original) {
    original = readAsset(pdf).then(file => file.arrayBuffer()).then(bytes => PDFDocument.load(bytes))
      .catch(error => { originals.delete(sources); throw error; });
    originals.set(sources, original);
  }
  return original;
}

// PDF.js supplies the visible appearances in paint order and the fit matrix
// for each one. The form's own matrix remains in its stream dictionary.
export function annotationForms(document: PDFDocument, index: number, appearances: Appearance[]) {
  const annotations = document.getPages()[index].node.lookup(PDFName.of("Annots"));
  if (!(annotations instanceof PDFArray)) return;
  const refs = annotations.asArray();
  const byId = new Map<string, number>();
  for (const [i, ref] of refs.entries()) {
    if (ref instanceof PDFRef) byId.set(ref.objectNumber + "R" + (ref.generationNumber || ""), i);
  }
  const painted = new Set<number>();
  const forms = [];
  for (const { id, rect, fit } of appearances) {
    const i = byId.get(id);
    if (i === undefined || rect?.length !== 4 || fit?.length !== 6) return;
    const annotation = annotations.lookup(i);
    if (!(annotation instanceof PDFDict)) return;
    const appearance = annotation.lookup(PDFName.of("AP"));
    if (!(appearance instanceof PDFDict)) return;
    let stream = appearance.lookup(PDFName.of("N"));
    const state = annotation.lookup(PDFName.of("AS"));
    if (stream instanceof PDFDict && state instanceof PDFName) stream = stream.lookup(state);
    if (!(stream instanceof PDFRawStream)) return;
    painted.add(i);
    forms.push({ rect, fit, stream });
  }
  return { document, forms, remaining: refs.filter((_, i) => !painted.has(i)) };
}
