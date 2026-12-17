import { presetCurve } from "./presets";
import { defaultCircle, transparent, type Cap, type CapSize } from "../style";
import { readCurve } from "./curve";
import { fitPath, type Knot } from "../path";
import type { Box } from "../scene";
import type { Artwork } from "../media/pdf";
import type { Palette } from "./paint";
import { child, first, num } from "./xml";

// Callout tips can sit outside the shape. Expand symmetrically so rotation
// and animation keep the same pivot, and rescale tangents along with knots.
function fitCurveAxis(box: Box, nodes: Knot[], axis: "x" | "y") {
  const size = axis === "x" ? "width" : "height";
  const factor = nodes.reduce((f, p) => Math.max(f, Math.abs(2*p[axis]-1)), 1);
  if (factor === 1 && nodes.every(p => p[axis] >= 0 && p[axis] <= 1)) return;
  box[axis] -= box[size]*(factor-1)/2;
  box[size] *= factor;
  for (const p of nodes) {
    p[axis] = Math.max(0, Math.min(1, (p[axis]-.5)/factor+.5));
    if (p.handle) p.handle[axis] /= factor;
    if (p.incoming) p.incoming[axis] /= factor;
  }
}

export function shapeLayer(node: Element, box: Box, palette: Palette, scale: number): Artwork | undefined {
  const props = child(node,"spPr");
  const geometry = first(props,"prstGeom");
  const preset = geometry?.getAttribute("prst");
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
  const xfrm = child(props,"xfrm");
  const flipped = (key: string) => ["1","true"].includes(xfrm?.getAttribute(key) ?? "");
  const h = flipped("flipH"), v = flipped("flipV");
  const curve = paths?.length === 1 ? readCurve(paths[0], h, v)
    : geometry && preset && !["rect","ellipse","roundRect","line","straightConnector1"].includes(preset)
      ? presetCurve(geometry, width/scale, height/scale, h, v) : undefined;
  if (curve || node.localName === "cxnSp" || preset === "line" || preset === "straightConnector1") {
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
    if (curve) {
      const bounds = { ...box };
      fitCurveAxis(bounds, curve.nodes, "x");
      fitCurveAxis(bounds, curve.nodes, "y");
      return { ...bounds, style: curve.closed ? style : ends, content: curve };
    }
    return {...fitPath("line", [{x:h?x+width:x,y:v?y+height:y},{x:h?x:x+width,y:v?y:y+height}],false),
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
