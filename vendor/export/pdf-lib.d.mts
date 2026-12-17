declare class PDFObject { private readonly object: symbol }
declare class PDFContext { private readonly context: symbol }
export class PDFName extends PDFObject {
  static of(name: string): PDFName;
}
export class PDFObjectCopier {
  static for(source: PDFContext, destination: PDFContext): PDFObjectCopier;
  copy(value: PDFObject): PDFObject;
}
export class PDFDocument {
  readonly context: PDFContext;
  readonly catalog: { get(key: PDFName): PDFObject | undefined; set(key: PDFName, value: PDFObject): void };
  static load(bytes: ArrayBuffer): Promise<PDFDocument>;
  insertPage(index: number, page: PDFPage): PDFPage;
  copyPages(source: PDFDocument, indices: number[]): Promise<PDFPage[]>;
  addPage(page: PDFPage): void;
  static create(): Promise<PDFDocument>;
  getPageCount(): number;
  embedPng(data: string): Promise<unknown>;
  addPage(size: [number, number]): {drawImage(image: unknown, options: {width:number; height:number}):void};
  save(): Promise<Uint8Array>;
}
declare class PDFPage { private readonly page: symbol; }
