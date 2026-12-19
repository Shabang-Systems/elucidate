import { pathData, type Knot } from "../path";
import paper from "../media/pdf-geometry";
import { shadingPaint, type Shading } from "../media/pdf-gradient";
import { opacity, svgColor } from "./svg-style";

const unit = { x: 0, y: 0, width: 1, height: 1 };

function svgStop(stop: Element, alpha: number): [number, string] | undefined {
  if (stop.localName !== "stop" || stop.children.length) return;
  let color = stop.getAttribute("stop-color") ?? "black";
  let strength = stop.getAttribute("stop-opacity") ?? "1";
  for (const rule of stop.getAttribute("style")?.split(";") ?? []) {
    if (!rule.trim()) continue;
    const [key, value] = rule.split(":").map(s => s.trim());
    if (!value) return;
    if (key === "stop-color") color = value;
    else if (key === "stop-opacity") strength = value;
    else return;
  }
  const offset = opacity(stop.getAttribute("offset") ?? "0");
  color = color.trim().toLowerCase();
  if (["none", "currentcolor"].includes(color)) return;
  const ink = svgColor(color, alpha * opacity(strength), "", true);
  if (!ink || !Number.isFinite(offset)) return;
  return [offset, ink];
}

// A native path paints against its own bounds. Recover those bounds before
// the SVG viewBox transform, including extrema between Bézier anchors.
export function svgGradient(node: Element, d: string, matrix: DOMMatrix, alpha: number, visible?: Knot[]) {
  const radial = node.localName === "radialGradient";
  if (!radial && node.localName !== "linearGradient") return;
  const user = node.getAttribute("gradientUnits") === "userSpaceOnUse";
  if (matrix.b || matrix.c || !matrix.a || !matrix.d) return;
  const keys = radial ? ["cx","cy","r","fx","fy","fr"] : ["x1","y1","x2","y2"];
  for (const attr of node.attributes) {
    if (attr.name === "spreadMethod" && attr.value === "pad") continue;
    if (!["id","gradientUnits","gradientTransform",...keys].includes(attr.name)) return;
  }
  const stops: Shading[3] = [];
  for (const stop of node.children) {
    const parsed = svgStop(stop, alpha);
    if (!parsed) return;
    const [offset, ink] = parsed;
    stops.push([Math.max(stops[stops.length-1]?.[0] ?? 0, offset), ink]);
  }
  const coord = (key: string, fallback: number) => {
    const raw = node.getAttribute(key)?.trim();
    if (!raw) return fallback;
    if (raw.endsWith("%")) return user ? NaN : Number(raw.slice(0,-1)) / 100;
    return Number(raw);
  };
  const half = user ? NaN : .5;
  const x = radial ? coord("cx", half) : coord("x1", 0);
  const y = radial ? coord("cy", half) : coord("y1", 0);
  const endX = radial ? coord("fx", x) : coord("x2", user ? NaN : 1);
  const endY = radial ? coord("fy", y) : coord("y2", 0);
  const radius = radial ? coord("r", half) : 1;
  const inner = radial ? coord("fr",0) : 0;
  if (![x,y,endX,endY,radius,inner].every(Number.isFinite) || radius <= 0 || inner < 0 || inner >= radius) return;

  // A crop changes the native path bounds. Express the original gradient
  // in picture space before sampling the part that remains visible.
  const original = user || visible ? new paper.CompoundPath(d).bounds : unit;
  const bounds = visible ? new paper.CompoundPath(pathData(visible, true)).bounds : original;
  if (!(bounds.width > 0 && bounds.height > 0)) return;
  let transform = new DOMMatrix();
  if (visible) {
    transform = user ? matrix : matrix.translate(original.x, original.y).scale(original.width, original.height);
  } else if (matrix.a < 0 || matrix.d < 0) {
    transform = transform.translate(bounds.x + bounds.width/2, bounds.y + bounds.height/2)
      .scale(Math.sign(matrix.a), Math.sign(matrix.d)).translate(-bounds.x - bounds.width/2, -bounds.y - bounds.height/2);
  }
  if (node.hasAttribute("gradientTransform")) {
    const list = (node as SVGGradientElement).gradientTransform?.baseVal;
    if (!list?.numberOfItems) return;
    for (let i = 0; i < list.numberOfItems; i++) transform = transform.multiply(list.getItem(i).matrix);
  }
  return shadingPaint(["RadialAxial", radial ? "radial" : "axial", null, stops,
    radial ? [endX,endY] : [x,y], radial ? [x,y] : [endX,endY], inner, radius], bounds, transform);
}
