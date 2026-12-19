import { radial } from "../arc";
import type { Artwork } from "../media/pdf";
import { defaultCircle, defaultText, defaultType, transparent } from "../style";
import { chartOption, chartSeries } from "./chart-data";
import { segments, traceCurve } from "./curve";
import type { Layer } from "./deck";
import type { Palette } from "./paint";
import { child, first, num } from "./xml";

type Member = { series:number; category:number };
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
    const size = Math.min(1024,Math.max(1,num(run,"sz",source?.localName === "title" ? 1800 : 1200)*127*this.scale));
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
      const labels = row.labels;
      if (!labels || chartOption(pt.label,"delete")) continue;
      const value = (key:string) => chartOption(pt.label,key,chartOption(labels,key));
      const lines = [value("showSerName") && row.name,value("showCatName") && pt.category,
        value("showVal") && String(pt.value), value("showPercent") && Math.round(sweep/3.6)+"%"].filter(Boolean);
      const label = lines.join(child(labels,"separator")?.textContent ?? ", ");
      const anchor = radial(angle,inner ? (inner+outer)/2 : outer*.65);
      if (label) this.text(label,cx+anchor.x,cy+anchor.y,Math.max(this.em*4,outer),pt.label ?? labels,member);
    }
  }

  layers(root:Element, width:number, height:number) {
    const chart = child(root,"chart"), area = child(chart,"plotArea");
    const plot = child(area,"doughnutChart") ?? child(area,"pieChart");
    if (!plot || width <= 0 || height <= 0) return [];
    const series = chartSeries(plot);
    const w = width*this.scale, h = height*this.scale;
    const title = child(chart,"title");
    const caption = Array.from(title?.getElementsByTagNameNS("*","t") ?? [], n => n.textContent).join("") || first(title,"v")?.textContent;
    const legend = child(chart,"legend");
    const position = child(legend,"legendPos")?.getAttribute("val") ?? "r";
    const side = position === "l" || position === "r";
    const space = legend && !chartOption(legend,"overlay") ? (side ? w*.22 : this.em*1.7) : 0;
    const top = caption && !chartOption(title,"overlay") ? this.em*2.2 : 0;
    const manual = child(child(area,"layout"),"manualLayout");
    const x = num(child(manual,"x"),"val",position==="l" ? space/w : 0)*w;
    const y = num(child(manual,"y"),"val",(top+(position==="t" ? space : 0))/h)*h;
    const pw = num(child(manual,"w"),"val",1-(side ? space/w : 0))*w;
    const ph = num(child(manual,"h"),"val",1-(top+(side ? 0 : space))/h)*h;
    const vary = chartOption(plot,"varyColors",true);
    const bg = this.palette.surface(child(root,"spPr"),transparent);
    if (bg.fill !== transparent || bg.gradient) this.add({x:0,y:0,width:w,height:h,content:{kind:"rectangle"},style:{...defaultCircle,...bg}});
    if (caption) this.text(caption,w/2,this.em*1.1,w,title);
    const center = {x:x+pw/2,y:y+ph/2};
    const radius = Math.min(pw,ph)/2;
    if (!(radius > 0) || !series.length) return this.items;
    if (plot.localName === "pieChart") this.ring(plot, series[0], center, 0, radius);
    else {
      const hole = Math.max(0,Math.min(.9,num(child(plot,"holeSize"),"val",50)/100));
      const band = radius*(1-hole)/series.length;
      for (const [i, row] of series.entries()) {
        const outer = radius-(series.length-i-1)*band;
        this.ring(plot, row, center, Math.max(0,outer-band), outer);
      }
    }
    if (legend) {
      const row = series[0], n = row.data.length;
      for (const [i, pt] of row.data.entries()) {
        const slot = side ? w*.22 : w/n;
        const left = side ? (position==="l" ? 0 : w-slot) : i*slot;
        const cy = side ? h/2+(i-(n-1)/2)*this.em*1.5 : position==="t" ? top+this.em : h-this.em;
        this.add({x:left+this.em*.25,y:cy-this.em*.3,width:this.em*.6,height:this.em*.6,
          content:{kind:"rectangle"},style:this.paint(row,pt,vary)});
        this.text(pt.category,left+(slot+this.em)/2,cy,Math.max(1,slot-this.em),legend);
      }
    }
    return this.items;
  }
}
