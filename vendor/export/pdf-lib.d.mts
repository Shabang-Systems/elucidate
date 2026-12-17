export class PDFDocument {
  static load(bytes: ArrayBuffer): Promise<PDFDocument>;
  insertPage(index: number, page: PDFPage): PDFPage;
  copyPages(source: PDFDocument, indices: number[]): Promise<PDFPage[]>;
  addPage(page: PDFPage): void;
  static create(): Promise<PDFDocument>;
  embedPng(data: string): Promise<unknown>;
  addPage(size: [number, number]): {drawImage(image: unknown, options: {width:number; height:number}):void};
  save(): Promise<Uint8Array>;
}
declare class PDFPage { private readonly page: symbol; }
