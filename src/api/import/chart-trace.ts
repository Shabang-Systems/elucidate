import { fitPath, smoothSketch } from "../path";
import type { Artwork } from "../media/pdf";
import { defaultCircle, transparent } from "../style";
import type { RadarLayout } from "./radar-layout";
import type { Sample } from "./category-layout";
import { chartOption, type chartSeries } from "./chart-data";
import type { Palette } from "./paint";
import { child, num } from "./xml";

type Series = ReturnType<typeof chartSeries>[number];

function stroke(props:Element | undefined, palette:Palette, color:string, width:number, scale:number) {
  const line = child(props,"ln");
  const ink = palette.paint(line,color);
  return {stroke:ink,strokeWidth:ink === transparent ? 0 : Math.min(100,num(line,"w",width)*scale)};
}

export class ChartTrace {
  readonly paths: {art:Artwork; category:number}[] = [];
  readonly markers: {art:Artwork; category:number}[] = [];

  constructor(plot:Element, row:Series, samples:Sample[], palette:Palette, scale:number, blanks:string, split:boolean, radar?:RadarLayout) {
    const scatter = child(plot,"scatterStyle")?.getAttribute("val");
    const filled = child(plot,"radarStyle")?.getAttribute("val")==="filled";
    const area = plot.localName.startsWith("area") || filled;
    const accent = palette.scheme("accent"+(1+row.index%6),"#3E7CB1");
    const props = child(row.series,"spPr");
    const surface = area ? palette.surface(props,accent) : {fill:transparent};
    const style = {...defaultCircle,...surface,...stroke(props,palette,area ? transparent : accent,28575,scale)};
    const smooth = !area && chartOption(row.series,"smooth",chartOption(plot,"smooth",scatter?.startsWith("smooth")));
    const runs: Sample[][] = [];
    for (const sample of samples) {
      const run = runs[runs.length-1];
      if (!run || (blanks === "gap" && sample.pt.idx !== run[run.length-1].pt.idx+1)) runs.push([sample]);
      else run.push(sample);
    }
    const loop = radar && (samples.length===radar.count || blanks==="span");
    if (radar && runs.length>1 && samples[0].pt.idx===0 && samples[samples.length-1].pt.idx===radar.count-1) {
      runs[0] = runs.pop()!.concat(runs[0]);
    }
    for (const run of runs) {
      if (scatter === "marker" || scatter === "none" || run.length < 2 || (!area && !style.strokeWidth)) continue;
      if (loop && split) run.push(run[0]);
      const points = run.map(({x,y})=>({x,y}));
      const knots = smooth ? smoothSketch(points) : points;
      // Retain a single editable curve unless the show addresses individual categories.
      const step = split ? 1 : run.length-1;
      for (let i=0;i<run.length-1;i+=step) {
        const nodes = knots.slice(i,i+step+1);
        if (filled && radar && (split || !loop)) nodes.push(radar.center);
        else if (area && !radar) {
          for (let j=i+step;j>=i;j--) nodes.push({x:run[j].x,y:run[j].base});
        }
        const art = {...fitPath("pen",nodes,area || (!!loop && !split)),style};
        this.paths.push({art,category:split ? run[i+step].pt.idx : -1-run[0].pt.idx});
      }
    }
    if (area) return;
    for (const {pt,x,y} of samples) {
      const art = chartMarker(plot,row,pt.style,x,y,palette,scale);
      if (art) this.markers.push({art,category:pt.idx});
    }
  }
}

export function chartMarker(plot:Element, row:Series, point:Element | undefined, x:number, y:number,
  palette:Palette, scale:number): Artwork | undefined {
  const accent = palette.scheme("accent"+(1+row.index%6),"#3E7CB1");
  const auto = ["diamond","square","triangle","circle"][row.index%4];
  const local = child(point,"marker") ?? child(row.series,"marker");
  const scatter = child(plot,"scatterStyle")?.getAttribute("val") ?? "";
  const enabled = chartOption(plot,"marker",scatter.toLowerCase().endsWith("marker") || child(plot,"radarStyle")?.getAttribute("val")==="marker");
  const symbol = child(local,"symbol")?.getAttribute("val") ?? (enabled ? auto : "none");
  if (symbol === "none") return;
  const size = Math.max(1,Math.min(72,num(child(local,"size"),"val",5)))*12700*scale;
  const r = size/2;
  const paint = child(local,"spPr");
  const markerStyle = {...defaultCircle,...palette.surface(paint,accent),...stroke(paint,palette,transparent,12700,scale)};
  const kind = symbol === "auto" ? auto : symbol;
  if (["plus","x","star","dash","dot"].includes(kind)) {
    const nodes = [];
    const arms = kind === "star" ? 3 : kind === "dot" || kind === "dash" ? 1 : 2;
    for (let i=0;i<arms;i++) {
      const angle = i*Math.PI/arms+(kind === "x" ? Math.PI/4 : 0);
      const dx = Math.cos(angle)*r, dy = Math.sin(angle)*r;
      nodes.push({x:x-dx,y:y-dy,move:i>0},{x:x+dx,y:y+dy});
    }
    return {...fitPath("pen",nodes,false),style:{...defaultCircle,fill:transparent,...stroke(paint,palette,accent,12700,scale)}};
  }
  const shape = kind === "triangle" || kind === "diamond"
    ? fitPath("pen",kind === "triangle" ? [{x,y:y-r},{x:x+r,y:y+r},{x:x-r,y:y+r}]
      : [{x,y:y-r},{x:x+r,y},{x,y:y+r},{x:x-r,y}],true)
    : {x:x-r,y:y-r,width:size,height:size,content:kind === "square" ? {kind:"rectangle" as const} : {kind:"circle" as const}};
  return {...shape,style:markerStyle};
}
