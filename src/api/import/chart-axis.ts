import { chartOption } from "./chart-data";
import { child, num } from "./xml";

export class ChartAxis {
  readonly visible: boolean;
  readonly direction: number;
  readonly ticks: {at:number;label:string}[] = [];
  private start: number;
  private end: number;

  constructor(readonly source: Element | undefined, readonly horizontal:boolean,
    private origin:number, private length:number, min:number, max:number, em:number, percent = false) {
    const scale = child(source,"scaling");
    this.visible = !chartOption(source,"delete") && child(source,"tickLblPos")?.getAttribute("val") !== "none";
    this.direction = (child(scale,"orientation")?.getAttribute("val") === "maxMin") === horizontal ? -1 : 1;
    this.start = min;
    this.end = max;
    if (source?.localName !== "valAx") return;
    const low = num(child(scale,"min"),"val",min), high = num(child(scale,"max"),"val",max);
    const format = child(source,"numFmt")?.getAttribute("formatCode") ?? "";
    const percentage = percent || format.includes("%");
    const spacing = horizontal ? em*(percentage ? 2.8 : 1.6) : em*1.3;
    const intervals = Math.max(1,Math.min(7,Math.floor(length/spacing)));
    const rough = (high-low || 1)/intervals;
    if (!(rough > 0 && Number.isFinite(rough))) return;
    const power = 10**Math.floor(Math.log10(rough));
    const auto = ([1,2,5,10].find(f => f*power >= rough) ?? 10)*power;
    const step = num(child(source,"majorUnit"),"val",auto);
    if (!(step > 0)) return;
    this.start = child(scale,"min") ? low : Math.floor(low/step)*step;
    this.end = child(scale,"max") ? high : Math.ceil(high/step)*step;
    const count = Math.floor((this.end-this.start)/step+1e-8);
    if (count > 1000) return;
    for (let i=0;i<=count;i++) {
      const tick = Number((this.start+i*step).toPrecision(12));
      const label = percentage ? Number((tick*100).toPrecision(12))+"%" : String(tick);
      this.ticks.push({at:this.at(tick),label});
    }
  }

  contains(value:number) {
    return value>=this.start && value<=this.end;
  }

  at(value:number) {
    const t = Math.max(0,Math.min(1,(value-this.start)/(this.end-this.start || 1)));
    return this.origin+this.length*(this.direction < 0 ? 1-t : t);
  }
}
