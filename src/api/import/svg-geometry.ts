import { contours, transformKnot } from "../path";
import { intersectFill } from "../media/pdf-intersection";
import { lengthValue, type defaults } from "./svg-style";

type Viewport = typeof defaults.viewport;

export function svgTransform(node: Element, parent: DOMMatrix, viewport: Viewport) {
  if (node.hasAttribute("transform")) {
    const list = (node as SVGGraphicsElement).transform?.baseVal;
    if (!list?.numberOfItems) return;
    for (let i = 0; i < list.numberOfItems; i++) parent = parent.multiply(list.getItem(i).matrix);
  }
  // The instance origin moves both its artwork and its clipping coordinates.
  if (node.localName === "use") {
    const x = svgLength(node, viewport, "x"), y = svgLength(node, viewport, "y");
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    return parent.translate(x,y);
  }
  return parent;
}

// Store clipping boundaries in the same normalized picture space as the paths.
export function svgMask(d: string, matrix: DOMMatrix) {
  const nodes = intersectFill(d, false, []);
  for (const knot of nodes) transformKnot(knot, matrix);
  return { contours: contours(nodes), evenOdd: false };
}

function svgLength(node: Element, viewport: Viewport, name: string, fallback = 0) {
  const value = node.getAttribute(name)?.trim();
  if (value == null) return fallback;
  const basis = name === "r" ? viewport.diagonal :
    ["x","x1","x2","cx","rx","width"].includes(name) ? viewport.x : viewport.y;
  return lengthValue(value, basis);
}

// Ellipses are the limiting case of a rounded rectangle. Use explicit
// quarter arcs so that both share the same editable corner tangents.
function roundedBox(x: number, y: number, w: number, h: number, rx: number, ry: number, ellipse = false) {
  if (![x,y,w,h,rx,ry].every(Number.isFinite) || w <= 0 || h <= 0 || rx < 0 || ry < 0) return;
  if (!rx || !ry) return `M${x} ${y}h${w}v${h}h${-w}Z`;
  rx = Math.min(rx, w / 2);
  ry = Math.min(ry, h / 2);
  const arc = `A${rx} ${ry} 0 0 1 `;
  const right = x + w, bottom = y + h;
  // SVG ellipses start at three o'clock. Dash phase depends on the first anchor.
  if (ellipse) return `M${right} ${y + ry}${arc}${x + rx} ${bottom}${arc}${x} ${y + ry}` +
    `${arc}${x + rx} ${y}${arc}${right} ${y + ry}Z`;
  const wide = w > 2 * rx, tall = h > 2 * ry;
  return [
    `M${x + rx} ${y}`, wide && `H${right - rx}`, `${arc}${right} ${y + ry}`,
    tall && `V${bottom - ry}`, `${arc}${right - rx} ${bottom}`,
    wide && `H${x + rx}`, `${arc}${x} ${bottom - ry}`,
    tall && `V${y + ry}`, `${arc}${x + rx} ${y}Z`,
  ].filter(Boolean).join(" ");
}

export function svgGeometry(node: Element, viewport: Viewport) {
  let d: string | undefined;
  if (node.localName === "rect") {
    const rx = svgLength(node, viewport, "rx", svgLength(node, viewport, "ry"));
    d = roundedBox(svgLength(node, viewport, "x"), svgLength(node, viewport, "y"),
      svgLength(node, viewport, "width"), svgLength(node, viewport, "height"), rx, svgLength(node, viewport, "ry", rx));
  } else if (node.localName === "circle" || node.localName === "ellipse") {
    const rx = svgLength(node, viewport, node.localName === "circle" ? "r" : "rx");
    const ry = node.localName === "circle" ? rx : svgLength(node, viewport, "ry");
    d = roundedBox(svgLength(node, viewport, "cx") - rx, svgLength(node, viewport, "cy") - ry, 2 * rx, 2 * ry, rx, ry, true);
  } else if (node.localName === "line") {
    const coords = ["x1","y1","x2","y2"].map(key => svgLength(node, viewport, key));
    if (!coords.every(Number.isFinite)) return;
    d = `M${coords.join(" ")}`;
  } else if (node.localName === "path") {
    d = node.getAttribute("d") ?? undefined;
  } else if (node.localName === "polygon" || node.localName === "polyline") {
    const points = node.getAttribute("points")?.trim().split(/[\s,]+/).map(Number);
    if (!points || points.length < 4 || points.length % 2 || !points.every(Number.isFinite)) return;
    d = `M${points.join(" ")}${node.localName === "polygon" ? "Z" : ""}`;
  }
  return d;
}

// Resolve only local geometry, sharing the recursion guard with painted copies.
export function svgInstance(node: Element, active: Set<Element>) {
  const href = node.getAttribute("href") ?? node.getAttribute("xlink:href");
  if (!href?.startsWith("#") || href.length < 2 || active.size >= 32) return;
  const target = node.ownerDocument.getElementById(href.slice(1));
  if (!target || ["svg","defs","clipPath"].includes(target.localName) || active.has(target)) return;
  return target;
}
