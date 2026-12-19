import { reflectedContent } from "../selection";
import { presetCurves, geometryGuides } from "./presets";
import { defaultCircle, transparent, type Cap, type CapSize } from "../style";
import { readCurve } from "./curve";
import { fitPath, type Knot } from "../path";
import type { Box } from "../scene";
import type { Artwork } from "../media/pdf";
import type { Palette } from "./paint";
import { child, first, num, percentage } from "./xml";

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

// DrawingML's four face shades mix each channel with black or white.
export function shade(color: string, mode: string) {
  const amount = mode.endsWith("Less") ? .2 : .4;
  const target = mode.startsWith("lighten") ? 255 : 0;
  return color.slice(0,7).replace(/[0-9a-f]{2}/gi, byte =>
    Math.round(parseInt(byte,16)*(1-amount) + target*amount).toString(16).padStart(2,"0")) + color.slice(7);
}

function lineCap(line: Element | undefined, key: string): [Cap, CapSize?] {
  const end = child(line,key);
  const name = end?.getAttribute("type");
  if (name === "oval" || name === "triangle" || name === "diamond" || name === "arrow" || name === "stealth") {
    const dimension = (value?: string | null) => value === "sm" || value === "lg" ? value : "med";
    return [name === "oval" ? "dot" : name, {
      width: dimension(end?.getAttribute("w")), length: dimension(end?.getAttribute("len")),
    }];
  }
  return [line?.getAttribute("cap") === "rnd" ? "round" : line?.getAttribute("cap") === "sq" ? "square" : "flat"];
}

export function shapeLayers(node: Element, box: Box, palette: Palette, scale: number, picture?: Artwork): Artwork[] {
  const props = child(node,"spPr");
  const geometry = first(props,"prstGeom");
  const preset = geometry?.getAttribute("prst");
  const line = child(props,"ln"), ref = first(node,"lnRef");
  const stroke = palette.paint(line,num(ref,"idx") ? palette.paint(ref,transparent) : transparent);
  const fillRef = first(node,"fillRef");
  const surface = palette.surface(props, transparent, fillRef);
  const strokeWidth = stroke === transparent && !child(line, "solidFill") ? 0 : Math.min(100,num(line,"w",12700)*scale);
  const style = { ...defaultCircle, ...surface, stroke, strokeWidth };
  const miter = child(line, "miter");
  if (miter) {
    style.strokeJoin = "miter";
    style.miterLimit = Math.max(1, percentage(miter, "lim", 8));
  } else if (child(line, "bevel")) style.strokeJoin = "bevel";
  else if (child(line, "round")) style.strokeJoin = "round";
  const {x,y,width,height} = box;
  if (preset === "roundRect") {
    const guides = child(geometry,"avLst")?.children ?? [];
    const guide = Array.from(guides).find(item => item.getAttribute("name") === "adj");
    const value = guide?.getAttribute("fmla")?.trim().match(/^val\s+([+-]?\d+)$/)?.[1];
    style.radius = Math.min(width,height) * Math.max(0, Math.min(.5, Number(value ?? 16667)/100000));
  }
  if (picture) {
    if (preset === "ellipse") style.oval = 100;
    for (const key of ["grayscale", "brightness", "contrast"] as const) {
      if (picture.style?.[key]) style[key] = picture.style[key];
    }
    return [{ ...picture, style }];
  }
  const custom = child(props, "custGeom");
  const paths = child(custom, "pathLst")?.children;
  const coordinates = custom && geometryGuides(custom, width/scale, height/scale);
  const xfrm = child(props,"xfrm");
  const flipped = (key: string) => ["1","true"].includes(xfrm?.getAttribute(key) ?? "");
  const h = flipped("flipH"), v = flipped("flipV");
  if (width === height && geometry && (preset === "pie" || preset === "donut" || preset === "blockArc")) {
    const guides = geometryGuides(geometry, width/scale, height/scale);
    if (guides) {
      const { resolve } = guides;
      const start = preset === "donut" ? 0 : resolve("stAng") / 60000;
      const sweep = preset === "donut" ? 360 : resolve("swAng") / 60000;
      // DrawingML measures band thickness against the diameter.
      const ratio = preset === "pie" ? 0 : 100 - resolve(preset === "donut" ? "a" : "a3") / 500;
      if (start >= 0 && start < 360 && sweep >= 1 && sweep <= 360 && ratio >= 0 && ratio <= 99) {
        const content = reflectedContent({kind:"circle", arc:{start, sweep, ratio}}, [h,v]);
        return [{...box, style, content}];
      }
    }
  }
  const curves = paths ? Array.from(paths).flatMap(path => {
    const content = readCurve(path,h,v,coordinates);
    const fill = path.getAttribute("fill") ?? "norm";
    const stroke = !["false","0"].includes(path.getAttribute("stroke") ?? "");
    return content ? [{content,fill,stroke}] : [];
  }) : geometry && preset && !["rect","ellipse","roundRect","line","straightConnector1"].includes(preset)
    ? presetCurves(geometry, width/scale, height/scale, h, v) : [];
  if (curves.length || node.localName === "cxnSp" || preset === "line" || preset === "straightConnector1") {
    const [startCap, startCapSize] = lineCap(line,"headEnd"), [endCap, endCapSize] = lineCap(line,"tailEnd");
    const ends = { ...style, startCap, endCap, ...(startCapSize && {startCapSize}), ...(endCapSize && {endCapSize}) };
    if (curves.length) return curves.map(({content,fill,stroke}) => {
      const bounds = { ...box };
      fitCurveAxis(bounds, content.nodes, "x");
      fitCurveAxis(bounds, content.nodes, "y");
      const paint = { ...(content.closed ? style : ends) };
      if (!stroke) {
        paint.stroke = transparent;
        paint.strokeWidth = 0;
      }
      if (fill === "none") {
        paint.fill = transparent;
        paint.gradient = undefined;
      } else if (fill !== "norm") {
        paint.fill = shade(paint.fill,fill);
        if (paint.gradient) {
          paint.gradient = { ...paint.gradient, color: shade(paint.gradient.color,fill) };
          if (paint.gradient.stops) paint.gradient.stops = paint.gradient.stops.map(s => ({ ...s, color: shade(s.color,fill) }));
        }
      }
      return { ...bounds, style: paint, content };
    });
    return [{...fitPath("line", [{x:h?x+width:x,y:v?y+height:y},{x:h?x:x+width,y:v?y:y+height}],false),
      style:ends}];
  }
  if (style.fill === transparent && !strokeWidth && !style.gradient) return [];
  if (preset === "ellipse") {
    if (width === height) return [{...box,style,content:{kind:"circle"}}];
    const nodes = [0,1,2,3].map(i => {
      const angle = Math.PI*i/2;
      return {x:.5+.5*Math.cos(angle),y:.5+.5*Math.sin(angle),handle:{x:-.276142*Math.sin(angle),y:.276142*Math.cos(angle)}};
    });
    return [{...box,style,content:{kind:"path",tool:"pen",closed:true,nodes}}];
  }
  return [{...box,style,content:{kind:"rectangle"}}];
}
