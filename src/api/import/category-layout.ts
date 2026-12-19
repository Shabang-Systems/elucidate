import type { Box } from "../scene";
import { ChartAxis } from "./chart-axis";
import { chartOption, type chartSeries } from "./chart-data";
import { child, num } from "./xml";

type Series = ReturnType<typeof chartSeries>;

function margin(axis:Element | undefined, size:number, extent:number) {
  if (chartOption(axis,"delete") || child(axis,"tickLblPos")?.getAttribute("val") === "none") return 0;
  return Math.min(extent*.3,size);
}

export type Sample = {
  pt:Series[number]["data"][number]; x:number; y:number; base:number; percent:number;
};

export class CategoryRanges {
  readonly categories = new Map<number,string>();
  readonly count: number;
  readonly normalized: boolean;
  readonly stacked: boolean;
  readonly min: number;
  readonly max: number;
  readonly ranges;

  constructor(plot:Element, series:Series) {
    const totals = new Map<number,number>();
    let count = 0;
    for (const row of series) {
      count = Math.max(count,row.count);
      for (const [i,name] of row.categories) this.categories.set(i,name);
      for (const p of row.data) {
        count = Math.max(count,p.idx+1);
        totals.set(p.idx,(totals.get(p.idx) ?? 0)+Math.abs(p.value));
      }
    }
    const grouping = child(plot,"grouping")?.getAttribute("val");
    const normalized = grouping === "percentStacked";
    const stacked = normalized || grouping === "stacked";
    // Bars stack on either side of zero. Lines and areas accumulate a single running total.
    const positive = new Map<number,number>(), negative = new Map<number,number>();
    let min = 0, max = 0;
    this.ranges = series.flatMap((row,i) => row.data.map(pt => {
      const share = pt.value/(totals.get(pt.idx) || 1);
      const stack = plot.localName.startsWith("bar") && pt.value < 0 ? negative : positive;
      const from = stacked ? stack.get(pt.idx) ?? 0 : 0;
      const to = from+(normalized ? share : pt.value);
      stack.set(pt.idx,to);
      min = Math.min(min,to);
      max = Math.max(max,to);
      return {row,i,pt,from,to,share};
    }));
    this.min = min;
    this.max = max;
    this.stacked = stacked;
    this.normalized = normalized;
    this.count = count;
  }
}

export class CategoryLayout {
  readonly traces = new Map<Series[number],Sample[]>();
  readonly category: ChartAxis;
  readonly value: ChartAxis;
  readonly box: Box;
  readonly bars: { row:Series[number]; pt:Series[number]["data"][number]; box:Box; percent:number }[] = [];

  constructor(plot:Element, series:Series, area:Element, bounds:Box, em:number) {
    const horizontal = child(plot,"barDir")?.getAttribute("val") === "bar";
    const cat = child(area,"catAx") ?? child(area,"dateAx"), val = child(area,"valAx");
    const edge = horizontal ? margin(val,em*1.4,bounds.width) : em*.6;
    const left = Math.max(edge,margin(horizontal ? cat : val,em*(horizontal ? 6 : 3.5),bounds.width));
    const below = margin(horizontal ? val : cat,em*1.7,bounds.height);
    this.box = child(child(area,"layout"),"manualLayout") ? bounds : {
      x:bounds.x+left,y:bounds.y+em*.5,width:bounds.width-left-edge,height:bounds.height-below-em*.5,
    };
    const {categories,count,normalized,stacked,min,max,ranges} = new CategoryRanges(plot,series);
    const {x,y,width,height} = this.box;
    this.value = new ChartAxis(val,horizontal,horizontal ? x : y,horizontal ? width : height,min,max,em,normalized);
    const centered = count > 1 && child(val,"crossBetween")?.getAttribute("val") === "midCat";
    const pad = centered ? .5 : 0;
    this.category = new ChartAxis(cat,!horizontal,horizontal ? y : x,horizontal ? height : width,pad,count-pad,em);
    if (!count || width <= 0 || height <= 0) return;
    const slot = (horizontal ? height : width)/count;
    const skip = Math.max(1,Math.ceil(count/1000),Math.ceil(num(child(cat,"tickLblSkip"),"val",Math.ceil(em*1.3/slot))));
    for (let i=0;i<count;i+=skip) {
      this.category.ticks.push({at:this.category.at(i+.5),label:categories.get(i) ?? String(i+1)});
    }
    if (!plot.localName.startsWith("bar")) {
      for (const {row,pt,from,to,share} of ranges) {
        const samples = this.traces.get(row) ?? [];
        samples.push({pt,x:this.category.at(pt.idx+.5),y:this.value.at(to),base:this.value.at(from),percent:share*100});
        this.traces.set(row,samples);
      }
      return;
    }
    const gap = Math.max(0,num(child(plot,"gapWidth"),"val",150)/100);
    const depth = plot.localName==="bar3DChart" && (child(plot,"grouping")?.getAttribute("val") ?? "standard")==="standard";
    const overlap = depth ? 1 : Math.min(1,num(child(plot,"overlap"),"val",stacked ? 100 : 0)/100);
    const stride = 1-overlap;
    const thickness = slot/(1+(series.length-1)*stride+gap);
    for (const {row,i,pt,from,to,share} of ranges) {
      const a = this.value.at(from), b = this.value.at(to);
      if (a === b) continue;
      const base = Math.min(a,b), length = Math.abs(a-b);
      const cross = this.category.at(pt.idx+.5)+(this.category.direction*stride*(i-(series.length-1)/2)-.5)*thickness;
      const box = horizontal ? {x:base,y:cross,width:length,height:thickness} : {x:cross,y:base,width:thickness,height:length};
      this.bars.push({row,pt,box,percent:share*100});
    }
  }
}
