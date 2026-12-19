import { fitPath, worldKnots } from "../path";
import type { Artwork } from "../media/pdf";
import type { Box, Point } from "../scene";
import { defaultCircle, transparent } from "../style";
import type { CategoryLayout } from "./category-layout";
import { chartOption, type chartSeries } from "./chart-data";
import type { Palette } from "./paint";
import { shade } from "./shapes";
import { child, first, num } from "./xml";

type Series = ReturnType<typeof chartSeries>[number];

class ChartCamera {
  readonly project: (x:number,y:number,z:number)=>Point;
  readonly reversed: boolean;

  constructor(chart:Element, box:Box, depth:number) {
    const view = child(chart,"view3D");
    const pitch = num(child(view,"rotX"),"val",15)*Math.PI/180;
    const yaw = num(child(view,"rotY"),"val",20)*Math.PI/180;
    const oblique = chartOption(view,"rAngAx",true);
    const perspective = oblique ? 0 : Math.tan(Math.max(0,Math.min(240,num(child(view,"perspective"),"val",30)))*Math.PI/720);
    const {x,y,width:w,height:h} = box;
    const sx = Math.sin(pitch), cx = Math.cos(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw);
    const distance = Math.hypot(w,h,depth);
    const rotate = (a:number,b:number,c:number) => {
      if (oblique) return {x:a+c*sy,y:b-c*sx};
      const z = c*cy-a*sy;
      const zoom = distance/(distance+perspective*(z*cx+b*sx));
      return {x:(a*cy+c*sy)*zoom,y:(b*cx-z*sx)*zoom};
    };
    const corners = [];
    for (const a of [-w/2,w/2]) for (const b of [-h/2,h/2]) for (const c of [-depth/2,depth/2]) {
      corners.push(rotate(a,b,c));
    }
    const left = Math.min(...corners.map(p=>p.x)), top = Math.min(...corners.map(p=>p.y));
    const width = Math.max(...corners.map(p=>p.x))-left, height = Math.max(...corners.map(p=>p.y))-top;
    this.project = (u:number,v:number,z:number) => {
      const p = rotate(u-x-w/2,v-y-h/2,(z-.5)*depth);
      return {x:x+w*(p.x-left)/(width || 1),y:y+h*(p.y-top)/(height || 1)};
    };
    this.reversed = !oblique && cy<0;
  }
}

export class ChartProjection extends ChartCamera {
  readonly grid: Artwork[] = [];
  readonly labels: {text:string;at:Point;width:number;source?:Element}[] = [];
  readonly planes = new Map<Series,{front:number;back:number}>();
  constructor(chart:Element, plot:Element, series:Series[], layout:CategoryLayout, em:number, palette:Palette) {
    const {x,y,width:w,height:h} = layout.box;
    const depthAxis = child(child(chart,"plotArea"),"serAx");
    const separate = (child(plot,"grouping")?.getAttribute("val") ?? "standard")==="standard";
    const slots = separate ? series.length : 1;
    const gap = Math.min(5,Math.max(0,num(child(plot,"gapDepth"),"val",150)/100));
    const count = series.reduce((n,row)=>Math.max(n,row.count,row.data.length),1);
    const depth = Math.min(w,h)*Math.min(1,slots/count)*Math.max(.2,Math.min(20,num(child(child(chart,"view3D"),"depthPercent"),"val",100)/100));
    super(chart,layout.box,depth);
    const {project} = this;
    const front = this.reversed ? 1 : 0, back = 1-front;
    for (const [i,row] of series.entries()) {
      const mid = separate ? (i+.5)/slots : .5;
      const half = .5/slots/(1+gap);
      this.planes.set(row,{front:mid+(front-back)*half,back:mid+(back-front)*half});
      if (depthAxis && !chartOption(depthAxis,"delete") && child(depthAxis,"tickLblPos")?.getAttribute("val")!=="none" && row.name) {
        const at = project(x+w,y+h,mid);
        this.labels.push({text:row.name,at:{x:at.x+em*2,y:at.y},width:em*4,source:depthAxis});
      }
    }
    for (const {ticks,source,visible,horizontal} of [layout.value,layout.category]) {
      const grid = child(source,"majorGridlines");
      const stroke = palette.paint(first(grid,"ln"),"#D9D9D9");
      for (const {at,label} of ticks) {
        const anchor = horizontal ? project(at,y+h,front) : project(x,at,front);
        if (grid && stroke!==transparent) {
          const nodes = horizontal ? [anchor,project(at,y+h,back),project(at,y,back)]
            : [anchor,project(x,at,back),project(x+w,at,back)];
          this.grid.push({...fitPath("pen",nodes,false),style:{...defaultCircle,fill:transparent,stroke,strokeWidth:1}});
        }
        if (visible) this.labels.push({text:label,source,width:em*5,
          at:horizontal ? {x:anchor.x,y:anchor.y+em*.8} : {x:anchor.x-em*1.4,y:anchor.y}});
      }
    }
  }

  faces(row:Series, art:Artwork) {
    const {front,back} = this.planes.get(row)!;
    const {x,y,width,height,style=defaultCircle} = art;
    const points = art.content.kind==="path" ? worldKnots(art.content,art)
      : [{x,y},{x:x+width,y},{x:x+width,y:y+height},{x,y:y+height}];
    const near = points.map(p=>this.project(p.x,p.y,front));
    const far = points.map(p=>this.project(p.x,p.y,back));
    const winding = Math.sign(near.reduce((area,p,i)=>{
      const q = near[(i+1)%near.length];
      return area+p.x*q.y-p.y*q.x;
    },0));
    const edges = [];
    for (let i=0;i<points.length;i++) {
      const j = (i+1)%points.length;
      const a = near[i], b = near[j], c = far[i];
      const cross = (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
      if (winding*cross>=-1e-6) continue;
      const fill = shade(style.fill,Math.abs(b.x-a.x)>Math.abs(b.y-a.y) ? "lightenLess" : "darkenLess");
      edges.push({art:{...fitPath("pen",[a,b,far[j],c],true),style:{...style,fill,gradient:undefined}},
        edge:i,depth:(a.y+b.y)/2});
    }
    edges.sort((a,b)=>a.depth-b.depth);
    return [...edges,{art:{...fitPath("pen",near,true),style},edge:-1}];
  }
}
