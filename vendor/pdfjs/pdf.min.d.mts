// Subset of the bundled pdfjs-dist 4.10.38 display API used by the importer.
export const GlobalWorkerOptions: {workerSrc:string};
export const AnnotationMode: { ENABLE: number };
export const OPS: Record<string,number>;
export const ImageKind: Record<string,number>;
export type Objects = {has(id:string):boolean; get(id:string):unknown; get(id:string, resolve:(value:unknown)=>void):void};
export type OptionalContent = { isVisible(group:unknown):boolean };
export interface Page {
  getViewport(opts:{scale:number}):{width:number;height:number;transform:number[]};
  getOperatorList(opts:{annotationMode:number}):Promise<{fnArray:number[]; argsArray:unknown[][]}>;
  commonObjs:Objects;
  objs:Objects;
  render(options:{canvasContext:CanvasRenderingContext2D; viewport: ReturnType<Page["getViewport"]>; transform?:number[]; background:string}):{promise:Promise<void>};
  cleanup():void;
}
export function getDocument(opts:Record<string,unknown>):{
  promise:Promise<{numPages:number; getOptionalContentConfig():Promise<OptionalContent>;getPage(number:number):Promise<Page>}>;
  destroy():Promise<void>;
};

export interface Page {
  _transport: { canvasFactory: unknown; filterFactory: unknown };
}
export class CanvasGraphics {
  constructor(ctx: CanvasRenderingContext2D, common: Objects, objects: Objects,
    canvasFactory: unknown, filterFactory: unknown, options: object);
  ctx: CanvasRenderingContext2D;
  beginDrawing(options: {viewport: {transform: number[]; scale: number}; background: string}): void;
  executeOperatorList(list: {fnArray: number[]; argsArray: unknown[][]}): number;
  setGState(entries: [string, boolean][]): void;
  compose(): void;
  endDrawing(): void;
}
