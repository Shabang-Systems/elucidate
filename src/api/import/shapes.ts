import { defaultCircle, transparent, type Cap, type CapSize } from "../style";
import { readCurve } from "./curve";
import { fitPath } from "../path";
import type { Box } from "../scene";
import type { Artwork } from "../media/pdf";
import type { Palette } from "./paint";
import { child, first, num } from "./xml";

export function shapeLayer(node: Element, box: Box, palette: Palette, scale: number): Artwork | undefined {
  const props = child(node,"spPr");
  const preset = first(props,"prstGeom")?.getAttribute("prst");
  const line = child(props,"ln"), ref = first(node,"lnRef");
  const stroke = palette.paint(line,num(ref,"idx") ? palette.paint(ref,transparent) : transparent);
  const fillRef = first(node,"fillRef");
  const fill = palette.paint(props,num(fillRef,"idx") ? palette.paint(fillRef,transparent) : transparent);
  const strokeWidth = stroke === transparent ? 0 : Math.min(100,num(line,"w",12700)*scale);
  const style = { ...defaultCircle, fill, stroke, strokeWidth };
  if (child(props,"gradFill")) {
    const colors = Array.from(props!.getElementsByTagNameNS("*","gs")).map(c => palette.paint(c,transparent));
    style.fill = colors[0] ?? fill;
    style.gradient = {kind:"vertical",color:colors[colors.length-1] ?? fill};
  }
  const {x,y,width,height} = box;
  const paths = child(child(props, "custGeom"), "pathLst")?.children;
  if (paths?.length === 1 || node.localName === "cxnSp" || preset === "line") {
    const xfrm = child(props,"xfrm");
    const h = num(xfrm,"flipH"), v = num(xfrm,"flipV");
    const dimension = (value?: string | null) => value === "sm" || value === "lg" ? value : "med";
    const cap = (key: string): [Cap, CapSize?] => {
      const end = child(line, key);
      const name = end?.getAttribute("type");
      if (name === "oval" || name === "triangle" || name === "diamond" || name === "arrow" || name === "stealth") {
        return [name === "oval" ? "dot" : name, {
          width: dimension(end?.getAttribute("w")), length: dimension(end?.getAttribute("len")),
        }];
      }
      return [line?.getAttribute("cap") === "rnd" ? "round" : line?.getAttribute("cap") === "sq" ? "square" : "flat"];
    };
    const [startCap, startCapSize] = cap("headEnd"), [endCap, endCapSize] = cap("tailEnd");
    const ends = { ...style, startCap, endCap, ...(startCapSize && {startCapSize}), ...(endCapSize && {endCapSize}) };
    if (paths?.length === 1) {
      const content = readCurve(paths[0], !!h, !!v);
      if (content) return { ...box, style: content.closed ? style : ends, content };
    } else return {...fitPath("line", [{x:x+h*width,y:y+v*height},{x:x+(1-h)*width,y:y+(1-v)*height}],false),
      style:ends};
  }
  if (fill === transparent && !strokeWidth && !style.gradient) return;
  if (preset === "ellipse") {
    if (width === height) return {...box,style,content:{kind:"circle"}};
    const nodes = [0,1,2,3].map(i => {
      const angle = Math.PI*i/2;
      return {x:.5+.5*Math.cos(angle),y:.5+.5*Math.sin(angle),handle:{x:-.276142*Math.sin(angle),y:.276142*Math.cos(angle)}};
    });
    return {...box,style,content:{kind:"path",tool:"pen",closed:true,nodes}};
  }
  if (preset === "roundRect") style.radius = Math.min(width,height)*Math.min(.5, Number(first(props,"gd")?.getAttribute("fmla")?.split(" ")[1] ?? 16667)/100000);
  return {...box,style,content:{kind:"rectangle"}};
}
