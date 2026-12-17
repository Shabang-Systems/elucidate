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
  embedPng(data: string | ArrayBuffer): Promise<unknown>;
  embedJpg(data: ArrayBuffer): Promise<unknown>;
  addPage(size: [number, number]): PDFPage;
  save(): Promise<Uint8Array>;
}
type Paint = { x: number; y: number; color: RGB; opacity: number; borderColor: RGB; borderWidth: number; borderOpacity: number };
type RGB = { type: "RGB"; red: number; green: number; blue: number };
export function rgb(red: number, green: number, blue: number): RGB;
export function clip(): PDFOperator;
export function endPath(): PDFOperator;
export function rectangle(x:number, y:number, width:number, height:number): PDFOperator;
export function pushGraphicsState(): PDFOperator;
export function popGraphicsState(): PDFOperator;
export function concatTransformationMatrix(a: number, b: number, c: number, d: number, e: number, f: number): PDFOperator;
declare class PDFOperator { private readonly operator: symbol }
export class PDFPage {
  pushOperators(...ops: PDFOperator[]): void;
  drawImage(image: unknown, options: {width:number; height:number; x?:number; y?:number; opacity?:number}): void;
  drawRectangle(options: Paint & {width: number; height: number}): void;
  drawEllipse(options: Paint & {xScale: number; yScale: number}): void;
}
