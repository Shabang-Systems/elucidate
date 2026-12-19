import { radial } from "../arc";
import { fitPath } from "../path";
import type { Box } from "../scene";
import type { Artwork } from "../media/pdf";
import { defaultCircle, transparent } from "../style";
import { CategoryRanges, type Sample } from "./category-layout";
import { ChartAxis } from "./chart-axis";
import { chartOption, type chartSeries } from "./chart-data";
import type { Palette } from "./paint";
import { child, num } from "./xml";

type Series = ReturnType<typeof chartSeries>;

export class RadarLayout {
  readonly traces = new Map<Series[number],Sample[]>();
  readonly grid: Artwork[] = [];
  readonly labels: {label:string;x:number;y:number;width:number;source?:Element}[] = [];
  readonly center;
  readonly count;

  constructor(plot:Element, series:Series, area:Element, box:Box, em:number, palette:Palette) {
    const {count,min,max,categories,ranges} = new CategoryRanges(plot,series);
    this.count = count;
    const center = this.center = {x:box.x+box.width/2,y:box.y+box.height/2};
    if (count<3 || count>32000) return;
    const cat = child(area,"catAx") ?? child(area,"dateAx"), val = child(area,"valAx");
    const names = !chartOption(cat,"delete") && child(cat,"tickLblPos")?.getAttribute("val")!=="none";
    const pad = names && !child(child(area,"layout"),"manualLayout") ? em : 0;
    const radius = Math.min(box.width/2-pad*3,box.height/2-pad*1.5);
    if (radius<=0) return;
    const axis = new ChartAxis(val,true,0,radius,min,max,em);
    const step = (child(child(cat,"scaling"),"orientation")?.getAttribute("val")==="maxMin" ? -360 : 360)/count;
    const point = (i:number,r:number) => {
      const offset = radial(i*step-90,r);
      return {x:center.x+offset.x,y:center.y+offset.y};
    };
    const spokes = child(cat,"majorGridlines"), rings = child(val,"majorGridlines");
    const gridStyle = (grid:Element | undefined) => {
      const line = child(child(grid,"spPr"),"ln");
      return {...defaultCircle,fill:transparent,stroke:palette.paint(line,"#D9D9D9"),
        strokeWidth:Math.min(100,num(line,"w",9525)*em/(12*12700))};
    };
    const skip = Math.max(1,Math.ceil(count/1000),Math.ceil(num(child(cat,"tickLblSkip"),"val",1)));
    const rays = [];
    for (let i=0;i<count;i++) {
      if (spokes) rays.push({...center,move:i>0},point(i,radius));
      if (names && i%skip===0) {
        const label = categories.get(i) ?? String(i+1);
        const anchor = point(i,radius+em);
        const offset = radial(i*step-90,em*Math.min(1.6,label.length*.17));
        this.labels.push({label,x:anchor.x+offset.x,y:anchor.y,width:em*5,source:cat});
      }
    }
    if (rays.length) this.grid.push({...fitPath("pen",rays,false),style:gridStyle(spokes)});
    for (const {at,label} of axis.ticks) {
      if (rings && at>0 && count*axis.ticks.length<=100000) {
        const nodes = Array.from({length:count},(_,i)=>point(i,at));
        this.grid.push({...fitPath("pen",nodes,true),style:gridStyle(rings)});
      }
      if (axis.visible) this.labels.push({label,x:center.x-em,y:center.y-at,width:em*2,source:val});
    }
    for (const {row,pt,to} of ranges) {
      const samples = this.traces.get(row) ?? [];
      samples.push({pt,...point(pt.idx,axis.at(to)),base:0,percent:0});
      this.traces.set(row,samples);
    }
  }
}
