export class PDFDocument {
  static create(): Promise<PDFDocument>;
  embedPng(data: string): Promise<unknown>;
  addPage(size: [number, number]): {drawImage(image: unknown, options: {width:number; height:number}):void};
  save(): Promise<Uint8Array>;
}
