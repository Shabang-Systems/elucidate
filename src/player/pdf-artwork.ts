import { clip, concatTransformationMatrix, endPath, popGraphicsState, pushGraphicsState, rectangle,
  type PDFDocument, type PDFPage } from "../../vendor/export/pdf-lib.mjs";
import type { Box } from "../api/scene";
import { readAsset } from "../api/media/assets";
import { layerMatrix, type Batch } from "./pdf-batches";
import { drawVectors } from "./pdf-overlay";

// Image references belong to a single document and can be reused across
// pages, including builds with a different crop or orientation.
export class PdfArtwork {
  private text?: import("./pdf-text").PdfText;
  private readonly images = new Map<string, unknown>();
  constructor(private readonly doc: PDFDocument) {}

  async draw(target: PDFPage, batch: Batch | { mode:"snapshot"; data:string; bounds:Box }) {
    if (batch.mode === "snapshot") {
      if (batch.data && batch.bounds) target.drawImage(await this.doc.embedPng(batch.data), batch.bounds);
      return;
    }
    if (batch.mode === "text") {
      this.text ??= new (await import("./pdf-text")).PdfText(this.doc);
      return this.text.draw(target,batch.layers[0],batch.height);
    }
    if (batch.mode === "vector") {
      drawVectors(target, batch);
      return;
    }
    const [layer] = batch.layers;
    if (layer.content?.kind !== "image") throw new Error("invalid_picture");
    const { src, crop } = layer.content;
    if (!this.images.has(src)) {
      const bytes = await (await readAsset(src)).arrayBuffer();
      this.images.set(src, /\.png$/i.test(src) ? await this.doc.embedPng(bytes) : await this.doc.embedJpg(bytes));
    }
    const [left,top,right,bottom] = crop ?? [0,0,0,0];
    const width = 1/(1-left-right), height = 1/(1-top-bottom);
    target.pushOperators(pushGraphicsState(), concatTransformationMatrix(...layerMatrix(layer,batch.height)));
    // Clipping an uncropped picture antialiases the same slanted edge twice.
    if (crop?.some(edge => edge > 0)) target.pushOperators(rectangle(0,0,1,1), clip(), endPath());
    target.drawImage(this.images.get(src), { x:-left*width, y:-bottom*height, width, height, opacity:layer.opacity ?? 1 });
    target.pushOperators(popGraphicsState());
  }
}
