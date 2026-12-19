import type { Box } from "../scene";
import { chartOption, type chartSeries } from "./chart-data";
import { child, first, num } from "./xml";

type Series = ReturnType<typeof chartSeries>[number];

// Reserve title and legend space before laying out the data in either orientation.
export class ChartFrame {
  readonly box: Box;
  readonly title?: Element;
  readonly caption?: string | null;
  readonly legend?: Element;
  readonly keys: {row:Series; pt:Series["data"][number]; name:string; left:number; cy:number; slot:number}[] = [];

  constructor(chart:Element, area:Element, series:Series[], cartesian:boolean, w:number, h:number, em:number) {
    const title = child(chart,"title");
    const caption = Array.from(title?.getElementsByTagNameNS("*","t") ?? [], n => n.textContent).join("") || first(title,"v")?.textContent;
    const legend = child(chart,"legend");
    const position = child(legend,"legendPos")?.getAttribute("val") ?? "r";
    const side = position === "l" || position === "r";
    const space = legend && !chartOption(legend,"overlay") ? (side ? w*.22 : em*1.7) : 0;
    const top = caption && !chartOption(title,"overlay") ? em*2.2 : 0;
    const manual = child(child(area,"layout"),"manualLayout");
    const x = num(child(manual,"x"),"val",position==="l" ? space/w : 0)*w;
    const y = num(child(manual,"y"),"val",(top+(position==="t" ? space : 0))/h)*h;
    const pw = num(child(manual,"w"),"val",1-(side ? space/w : 0))*w;
    const ph = num(child(manual,"h"),"val",1-(top+(side ? 0 : space))/h)*h;
    this.title = title;
    this.caption = caption;
    this.legend = legend;
    this.box = {x,y,width:pw,height:ph};
    if (legend && series.length) {
      const keys = cartesian ? series.map(row=>({row,pt:row.data[0],name:row.name}))
        : series[0].data.map(pt=>({row:series[0],pt,name:pt.category}));
      const n = keys.length;
      for (const [i, {row,pt,name}] of keys.entries()) {
        if (!pt) continue;
        const slot = side ? w*.22 : w/n;
        const left = side ? (position==="l" ? 0 : w-slot) : i*slot;
        const cy = side ? h/2+(i-(n-1)/2)*em*1.5 : position==="t" ? top+em : h-em;
        this.keys.push({row,pt,name,left,cy,slot});
      }
    }
  }
}
