import type { Box } from "../scene";
import type { Sample } from "./category-layout";
import { ChartAxis } from "./chart-axis";
import { chartOption, type chartSeries } from "./chart-data";
import { child, num } from "./xml";

type Series = ReturnType<typeof chartSeries>[number];

function axisRange(rows:Series[], field:"x"|"value", padding:number) {
  let low = Infinity, high = -Infinity;
  for (const row of rows) for (const pt of row.data) {
    low = Math.min(low,pt[field]);
    high = Math.max(high,pt[field]);
  }
  if (!Number.isFinite(low)) return [0,1] as const;
  const margin = (high-low || Math.abs(high) || 1)*padding;
  return [Math.min(0,low-margin),Math.max(0,high+margin)] as const;
}

export class XYLayout {
  readonly x: ChartAxis;
  readonly y: ChartAxis;
  readonly box: Box;
  readonly traces = new Map<Series,Sample[]>();
  readonly bubbles: {row:Series;pt:Sample["pt"];box:Box;percent:number}[] = [];

  constructor(plot:Element, series:Series[], area:Element, bounds:Box, em:number) {
    const axes = Array.from(area.children).filter(n=>n.localName==="valAx");
    const ids = Array.from(plot.children).filter(n=>n.localName==="axId").map(n=>n.getAttribute("val"));
    const axis = (i:number, sides:string[]) => axes.find(n=>child(n,"axId")?.getAttribute("val")===ids[i] && ids[i])
      ?? axes.find(n=>sides.includes(child(n,"axPos")?.getAttribute("val") ?? "")) ?? axes[i];
    const xAxis = axis(0,["b","t"]), yAxis = axis(1,["l","r"]);
    const left = chartOption(yAxis,"delete") ? 0 : Math.min(bounds.width*.3,em*3.5);
    const bottom = chartOption(xAxis,"delete") ? 0 : Math.min(bounds.height*.25,em*1.7);
    this.box = child(child(area,"layout"),"manualLayout") ? bounds : {
      x:bounds.x+left,y:bounds.y+em*.5,width:bounds.width-left-em,height:bounds.height-bottom-em*.5,
    };
    const {x,y,width,height} = this.box;
    const bubbles = plot.localName==="bubbleChart";
    const scale = Math.max(0,Math.min(3,num(child(plot,"bubbleScale"),"val",100)/100));
    const radius = Math.min(width,height)*scale/8;
    const xRange = axisRange(series,"x",bubbles ? radius/Math.max(1,width-2*radius) : 0);
    const yRange = axisRange(series,"value",bubbles ? radius/Math.max(1,height-2*radius) : 0);
    this.x = new ChartAxis(xAxis,true,x,width,...xRange,em);
    this.y = new ChartAxis(yAxis,false,y,height,...yRange,em);
    if (width<=0 || height<=0) return;

    const negative = chartOption(plot,"showNegBubbles");
    const byWidth = child(plot,"sizeRepresents")?.getAttribute("val")==="w";
    let max = 0;
    if (bubbles) for (const row of series) for (const pt of row.data) {
      max = Math.max(max,negative ? Math.abs(pt.bubble) : pt.bubble);
    }
    for (const row of series) {
      const samples:Sample[] = [];
      for (const pt of row.data) {
        if (!this.x.contains(pt.x) || !this.y.contains(pt.value)) continue;
        const cx = this.x.at(pt.x), cy = this.y.at(pt.value);
        if (!bubbles) samples.push({pt,x:cx,y:cy,base:this.y.at(0),percent:0});
        else if (pt.bubble>0 || (negative && pt.bubble<0)) {
          const fraction = Math.abs(pt.bubble)/max;
          const r = radius*(byWidth ? fraction : Math.sqrt(fraction));
          if (r>0) this.bubbles.push({row,pt,percent:0,box:{x:cx-r,y:cy-r,width:r*2,height:r*2}});
        }
      }
      if (samples.length) this.traces.set(row,samples);
    }
  }
}
