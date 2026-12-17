export default class Presentation {
  layout: string;
  defineLayout(value: {name:string;width:number;height:number}): void;
  author: string;
  addSlide(): { addImage(options: {data:string;x:number;y:number;w:number;h:number}): void };
  write(options: {outputType:"arraybuffer"}): Promise<ArrayBuffer>;
}
export class JSZip {
  static loadAsync(data: ArrayBuffer): Promise<JSZip>;
  generateAsync(opts: {type:"uint8array";compression:"DEFLATE"}): Promise<Uint8Array>;
  file(key: string, value: string | Uint8Array): JSZip;
  file(key: string): { _data?: {uncompressedSize: number}; async(type: "string"): Promise<string>; async(type: "blob"): Promise<Blob> } | null;
}
