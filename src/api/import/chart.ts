import { shade } from "./shapes";
import { ChartTrace, chartMarker } from "./chart-trace";
import { ChartFrame } from "./chart-frame";
import type { ChartAxis } from "./chart-axis";
import { ChartProjection } from "./chart-projection";
import { RadarLayout } from "./radar-layout";
import { XYLayout } from "./xy-layout";
import { CategoryLayout } from "./category-layout";
import { radial } from "../arc";
import type { Box } from "../scene";
import type { Artwork } from "../media/pdf";
import { defaultCircle, defaultText, defaultType, transparent } from "../style";
import { chartOption, chartSeries } from "./chart-data";
import { segments, traceCurve } from "./curve";
import type { Layer } from "./deck";
import type { Palette } from "./paint";
import { child, first, num } from "./xml";

type Member = { series:number; category:number; role?: "trace" | "marker" | `face-${number}` };
type Series = ReturnType<typeof chartSeries>[number];

export class Chart {
  readonly targets = new Map<Layer,Member>();
  private items: Layer[] = [];
  private scale: number;
  private em: number;
  private ink: string;
  constructor(private matrix: DOMMatrix, private groups:string[], private palette:Palette) {
    this.scale = Math.hypot(matrix.a,matrix.b);
    this.em = 12*12700*this.scale;
    this.ink = palette.scheme("tx1","#000000");
  }

  private add(art: Artwork, member?: Member) {
    const center = this.matrix.transformPoint({x:(art.x+art.width/2)/this.scale,y:(art.y+art.height/2)/this.scale});
    const layer = { ...art, x:center.x-art.width/2, y:center.y-art.height/2,
      id:crypto.randomUUID(), groups:this.groups, rotation:Math.atan2(this.matrix.b,this.matrix.a)*180/Math.PI };
    this.items.push(layer);
    if (member) this.targets.set(layer,member);
  }

  private text(text:string, x:number, y:number, width:number, source?:Element, member?:Member) {
    const run = first(source,"rPr") ?? first(source,"defRPr");
    const size = Math.min(1024,Math.max(1,num(run,"sz",source?.localName === "title" ? 1800 : this.em/(127*this.scale))*127*this.scale));
    this.add({ x:x-width/2,y:y-size*.75,width,height:size*1.5,content:{kind:"text",text},
      style:{...defaultText,fill:this.palette.paint(run,this.ink),typography:{...defaultType,align:"center",size,
        face:run?.getAttribute("b")==="1" ? "bold" : "regular"}} },member);
  }

  private paint(series: Series, point: Series["data"][number], vary: boolean) {
    const props = child(point.style,"spPr") ?? child(series.series,"spPr");
    const line = child(props,"ln");
    const accent = "accent" + (1+(vary ? point.idx : series.index)%6);
    const surface = this.palette.surface(props,this.palette.scheme(accent,"#3E7CB1"));
    const stroke = this.palette.paint(line,transparent);
    return {...defaultCircle,...surface,stroke,strokeWidth:stroke === transparent ? 0 : Math.min(100,num(line,"w",12700)*this.scale)};
  }

  private label(row:Series, pt:Series["data"][number], percent:number) {
    const labels = row.labels;
    if (!labels || chartOption(pt.label,"delete")) return "";
    const value = (key:string) => chartOption(pt.label,key,chartOption(labels,key));
    const lines = [value("showSerName") && row.name,value("showCatName") && pt.category,
      value("showVal") && String(pt.value), value("showBubbleSize") && String(pt.bubble), value("showPercent") && Math.round(percent)+"%"].filter(Boolean);
    return lines.join(child(labels,"separator")?.textContent ?? ", ");
  }

  private ring(plot:Element, row:Series, center:{x:number;y:number}, inner:number, outer:number) {
    const total = row.data.reduce((n,p) => n+Math.abs(p.value),0);
    if (!total || !Number.isFinite(total)) return;
    const vary = chartOption(plot,"varyColors",true);
    let start = num(child(plot,"firstSliceAng"),"val")-90;
    for (const pt of row.data) {
      if (!pt.value) continue;
      const sweep = Math.min(360,360*(Math.abs(pt.value)/total));
      const member = {series:row.index,category:pt.idx};
      const angle = start+sweep/2;
      const offset = radial(angle, outer*num(child(pt.style,"explosion") ?? child(row.series,"explosion"),"val")/100);
      const cx = center.x+offset.x, cy = center.y+offset.y;
      const style = this.paint(row,pt,vary);
      const arc = {start:(start%360+360)%360,sweep,ratio:inner/outer*100};
      const box = {x:cx-outer,y:cy-outer,width:outer*2,height:outer*2,style};
      if (sweep >= 1 && arc.ratio <= 99) this.add({...box,content:{kind:"circle",arc}},member);
      else {
        // Native arc handles have a one-degree minimum. Retain thinner wedges as editable curves.
        const a = radial(start,outer), b = radial(start+sweep,inner);
        const content = traceCurve(segments([["moveTo",outer+a.x,outer+a.y],["arcTo",outer,outer,start*60000,sweep*60000],
          ["lnTo",outer+b.x,outer+b.y],["arcTo",inner,inner,(start+sweep)*60000,-sweep*60000],["close"]]),
          outer*2,outer*2,false,false);
        if (content) this.add({...box,content},member);
      }
      start += sweep;
      const label = this.label(row,pt,sweep/3.6);
      const anchor = radial(angle,inner ? (inner+outer)/2 : outer*.65);
      if (label) this.text(label,cx+anchor.x,cy+anchor.y,Math.max(this.em*4,outer),pt.label ?? row.labels,member);
    }
  }

  private axis({source,ticks,horizontal,visible}:ChartAxis, box:Box) {
    const grid = child(source,"majorGridlines");
    const gridColor = this.palette.paint(first(grid,"ln"),"#D9D9D9");
    const width = this.em*(source?.localName === "valAx" ? 3.2 : 5.7);
    for (const tick of ticks) {
      if (grid && gridColor !== transparent) {
        const line = horizontal ? {x:tick.at,y:box.y,width:1,height:box.height} : {x:box.x,y:tick.at,width:box.width,height:1};
        this.add({...line,content:{kind:"rectangle"},style:{...defaultCircle,fill:gridColor}});
      }
      if (!visible) continue;
      if (horizontal) this.text(tick.label,tick.at,box.y+box.height+this.em*.85,width,source);
      else this.text(tick.label,box.x-width/2-this.em*.3,tick.at,width,source);
    }
  }

  private mark(row:Series, art:Artwork, member:Member, projection?:ChartProjection) {
    if (!projection) return this.add(art,member);
    for (const face of projection.faces(row,art)) {
      this.add(face.art,face.edge<0 ? member : {...member,role:`face-${face.edge}`});
    }
  }

  private cartesian(plot:Element, layout:CategoryLayout | XYLayout, blanks:string, split:boolean, vary:boolean, projection?:ChartProjection) {
    const numeric = layout instanceof XYLayout;
    if (projection) {
      for (const art of projection.grid) this.add(art);
      for (const {text,at,width,source} of projection.labels) this.text(text,at.x,at.y,width,source);
    } else {
      this.axis(numeric ? layout.x : layout.value,layout.box);
      this.axis(numeric ? layout.y : layout.category,layout.box);
    }
    const marks = numeric ? layout.bubbles : layout.bars;
    for (const mark of marks) {
      const {row,pt,box} = mark;
      const member = {series:row.index,category:pt.idx};
      const style = this.paint(row,pt,vary);
      if (numeric && !style.gradient && chartOption(pt.style,"bubble3D",chartOption(row.series,"bubble3D"))) {
        const color = style.fill;
        style.fill = shade(color,"lighten");
        style.gradient = {kind:"radial",ellipse:[.34,.29,.72,.72],color:shade(color,"darken"),
          stops:[{offset:.5,color}]};
      }
      this.mark(row,{...box,content:numeric ? {kind:"circle"} : {kind:"rectangle"},style},member,projection);
      const label = this.label(row,pt,mark.percent);
      const x = box.x+box.width/2, y = box.y+box.height/2;
      const at = projection ? projection.project(x,y,projection.planes.get(row)!.front) : {x,y};
      if (label) this.text(label,at.x,at.y,Math.max(box.width,this.em*3),pt.label ?? row.labels,member);
    }
    this.seriesTraces(plot,layout,blanks,split,projection);
  }

  private seriesTraces(plot:Element, layout:CategoryLayout | XYLayout | RadarLayout, blanks:string, split:boolean, projection?:ChartProjection) {
    const traces = Array.from(layout.traces);
    if (projection && !projection.reversed) traces.reverse();
    for (const [row,samples] of traces) {
      const trace = new ChartTrace(plot,row,samples,this.palette,this.scale,blanks,split,layout instanceof RadarLayout ? layout : undefined);
      for (const {art,category} of trace.paths) this.mark(row,art,{series:row.index,category,role:"trace"},projection);
      for (const {art,category} of trace.markers) this.add(art,{series:row.index,category,role:"marker"});
      for (const {pt,x,y,percent} of samples) {
        const label = this.label(row,pt,percent);
        const at = projection ? projection.project(x,y,projection.planes.get(row)!.front) : {x,y};
        if (label) this.text(label,at.x,at.y-this.em,this.em*5,pt.label ?? row.labels,{series:row.index,category:pt.idx});
      }
    }
  }

  layers(root:Element, width:number, height:number, split = false) {
    const chart = child(root,"chart"), area = child(chart,"plotArea");
    const numeric = child(area,"scatterChart") ?? child(area,"bubbleChart");
    const volume = child(area,"area3DChart") ?? child(area,"bar3DChart");
    const cartesian = numeric ?? volume ?? child(area,"barChart") ?? child(area,"lineChart") ?? child(area,"areaChart");
    const radar = child(area,"radarChart");
    const plot = cartesian ?? radar ?? child(area,"doughnutChart") ?? child(area,"pieChart");
    if (!chart || !area || !plot || width <= 0 || height <= 0) return [];
    const defaults = first(child(root,"txPr"),"defRPr");
    this.em = Math.min(1024,Math.max(1,num(defaults,"sz",1200)*127*this.scale));
    this.ink = this.palette.paint(defaults,this.ink);
    const blanks = child(chart,"dispBlanksAs")?.getAttribute("val") ?? "gap";
    const series = chartSeries(plot,blanks,chartOption(root,"date1904"));
    const w = width*this.scale, h = height*this.scale;
    const frame = new ChartFrame(chart,area,series,!!cartesian || !!radar,w,h,this.em);
    const {x,y,width:pw,height:ph} = frame.box;
    const vary = chartOption(plot,"varyColors",!cartesian);
    const bg = this.palette.surface(child(root,"spPr"),transparent);
    if (bg.fill !== transparent || bg.gradient) this.add({x:0,y:0,width:w,height:h,content:{kind:"rectangle"},style:{...defaultCircle,...bg}});
    if (frame.caption) this.text(frame.caption,w/2,this.em*1.1,w,frame.title);
    const center = {x:x+pw/2,y:y+ph/2};
    const radius = Math.min(pw,ph)/2;
    if (!(radius > 0) || !series.length) return this.items;
    if (radar) {
      const layout = new RadarLayout(plot,series,area,frame.box,this.em,this.palette);
      for (const art of layout.grid) this.add(art);
      this.seriesTraces(plot,layout,blanks,split);
      for (const {label,x,y,width,source} of layout.labels) this.text(label,x,y,width,source);
    } else if (numeric) {
      this.cartesian(plot,new XYLayout(plot,series,area,frame.box,this.em),blanks,split,vary);
    } else if (cartesian) {
      const layout = new CategoryLayout(plot,series,area,frame.box,this.em);
      const projection = volume && new ChartProjection(chart,plot,series,layout,this.em,this.palette);
      if (projection && !projection.reversed) layout.bars.reverse();
      this.cartesian(plot,layout,blanks,split,vary,projection);
    } else if (plot.localName === "pieChart") this.ring(plot, series[0], center, 0, radius);
    else {
      const hole = Math.max(0,Math.min(.9,num(child(plot,"holeSize"),"val",50)/100));
      const band = radius*(1-hole)/series.length;
      for (const [i, row] of series.entries()) {
        const outer = radius-(series.length-i-1)*band;
        this.ring(plot, row, center, Math.max(0,outer-band), outer);
      }
    }
    for (const {row,pt,name,left,cy,slot} of frame.keys) {
      if (plot.localName === "lineChart" || plot.localName === "scatterChart" ||
          (radar && child(plot,"radarStyle")?.getAttribute("val")!=="filled")) {
        const line = child(child(row.series,"spPr"),"ln");
        const fill = this.palette.paint(line,this.palette.scheme("accent"+(1+row.index%6),"#3E7CB1"));
        const height = Math.max(1,num(line,"w",28575)*this.scale);
        const scatter = child(plot,"scatterStyle")?.getAttribute("val");
        if (scatter !== "marker" && scatter !== "none" && fill !== transparent) this.add({x:left,y:cy-height/2,width:this.em,height,
          content:{kind:"rectangle"},style:{...defaultCircle,fill}});
        const marker = chartMarker(plot,row,undefined,left+this.em/2,cy,this.palette,this.scale);
        if (marker) this.add(marker);
      } else this.add({x:left+this.em*.25,y:cy-this.em*.3,width:this.em*.6,height:this.em*.6,
        content:plot.localName === "bubbleChart" ? {kind:"circle"} : {kind:"rectangle"},style:this.paint(row,pt,vary)});
      if (name) this.text(name,left+(slot+this.em)/2,cy,Math.max(1,slot-this.em),frame.legend);
    }
    return this.items;
  }
}
