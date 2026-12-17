export default class Presentation {
  layout: string;
  author: string;
  addSlide(): { addImage(options: {data:string;x:number;y:number;w:number;h:number}): void };
  write(options: {outputType:"arraybuffer"}): Promise<ArrayBuffer>;
}
