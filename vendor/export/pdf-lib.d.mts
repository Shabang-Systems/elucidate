declare class PDFObject { private readonly object: symbol }
export class PDFRef extends PDFObject {
  readonly objectNumber: number;
  readonly generationNumber: number;
}
declare class PDFContext {
  register(value: PDFObject): PDFRef;
  flateStream(bytes: Uint8Array, dict?: {Type:string; Subtype:string; BBox:number[]}): PDFRawStream;
  obj(values: Record<string, PDFObject>): PDFDict;
  obj(values: (PDFObject | number)[] | { Type:string; ca:number; CA?:number }): PDFObject;
}
export function mergeUint8Arrays(parts: Uint8Array[]): Uint8Array;
export class PDFRawStream extends PDFObject { readonly dict: PDFDict }
export class PDFArray extends PDFObject {
  asArray(): PDFObject[];
  size(): number;
  lookup(index: number): PDFObject;
}
export function decodePDFRawStream(stream: PDFRawStream): { decode(): Uint8Array };
export class PDFObjectParser {
  static forBytes(data: Uint8Array, context: PDFContext): PDFObjectParser;
  bytes: { moveTo(offset: number): void; offset(): number; done(): boolean; peek(): number; next(): number };
  skipWhitespaceAndComments(): void;
  parseObject(): PDFObject;
}
export class PDFName extends PDFObject {
  static of(name: string): PDFName;
}
export class PDFObjectCopier {
  static for(source: PDFContext, destination: PDFContext): PDFObjectCopier;
  copy(value: PDFObject): PDFObject;
}
export class PDFFont {
  readonly ref: PDFObject;
  readonly name: string;
  encodeText(text:string): PDFObject;
  widthOfTextAtSize(text: string, size: number): number;
}
export class PDFDict extends PDFObject {
  clone(): PDFDict;
  entries(): [PDFName, PDFObject][];
  lookup(key: PDFName): PDFObject | undefined;
  set(key: PDFName, value: PDFObject): void;
}
export class PDFDocument {
  registerFontkit(kit: unknown): void;
  embedFont(bytes: Uint8Array, options: {subset:boolean; features:Record<string,boolean>}): Promise<PDFFont>;
  readonly context: PDFContext;
  readonly catalog: PDFDict & { get(key: PDFName): PDFObject | undefined; set(key: PDFName, value: PDFObject): void };
  static load(bytes: ArrayBuffer): Promise<PDFDocument>;
  insertPage(index: number, page: PDFPage): PDFPage;
  copyPages(source: PDFDocument, indices: number[]): Promise<PDFPage[]>;
  addPage(page: PDFPage): void;
  static create(): Promise<PDFDocument>;
  getPageCount(): number;
  getPages(): PDFPage[];
  embedPng(data: string | ArrayBuffer): Promise<unknown>;
  embedJpg(data: ArrayBuffer): Promise<unknown>;
  addPage(size: [number, number]): PDFPage;
  save(): Promise<Uint8Array>;
}
type Paint = { x: number; y: number; color: RGB; opacity: number; borderColor: RGB; borderWidth: number; borderOpacity: number };
type RGB = { type: "RGB"; red: number; green: number; blue: number };
export function rgb(red: number, green: number, blue: number): RGB;
export function drawObject(name: PDFName): PDFOperator;
export function clip(): PDFOperator;
export function asPDFNumber(value: number): PDFObject;
export function setLineJoin(style: 0 | 1 | 2): PDFOperator;
export function endPath(): PDFOperator;
export function rectangle(x:number, y:number, width:number, height:number): PDFOperator;
export function pushGraphicsState(): PDFOperator;
export function popGraphicsState(): PDFOperator;
export function concatTransformationMatrix(a: number, b: number, c: number, d: number, e: number, f: number): PDFOperator;
export class PDFOperator {
  static of(name:string, args:PDFObject[]): PDFOperator;
}
export function beginText(): PDFOperator;
export function endText(): PDFOperator;
export function setFontAndSize(key: PDFName, size:number): PDFOperator;
export function setStrokingColor(color:RGB): PDFOperator;
export function setLineWidth(width:number): PDFOperator;
export function setTextRenderingMode(mode:number): PDFOperator;
export function setFillingColor(color:RGB): PDFOperator;
export function setGraphicsState(key:PDFName): PDFOperator;
export function setTextMatrix(a:number,b:number,c:number,d:number,e:number,f:number): PDFOperator;
export class PDFPage {
  pushOperators(...ops: PDFOperator[]): void;
  static of(node: PDFObject, ref: PDFObject, doc: PDFDocument): PDFPage;
  readonly node: PDFDict & {
    Resources(): PDFDict | undefined;
    newXObject(name: string, ref: PDFObject): PDFName;
    Contents(): PDFObject | undefined;
    set(key: PDFName, value: PDFObject): void;
    newFontDictionary(name:string, ref:PDFObject): PDFName;
    newExtGState(name:string, state:PDFObject): PDFName;
  };
  drawImage(image: unknown, options: {width:number; height:number; x?:number; y?:number; opacity?:number}): void;
  drawSvgPath(path: string, options: Partial<Paint> & {borderLineCap?: 0 | 1 | 2}): void;
  drawRectangle(options: Paint & {width: number; height: number}): void;
  drawEllipse(options: Paint & {xScale: number; yScale: number}): void;
}

export class Inflate {
  constructor(options: { windowBits: number });
  readonly ended: boolean;
  readonly strm: { next_in: number; total_out: number };
  onData: (chunk: Uint8Array) => void;
  push(data: Uint8Array): boolean;
}
