import { contours, transformKnot } from "../path";
import { intersectFill } from "../media/pdf-intersection";
import { lengthValue, svgViewport, type defaults } from "./svg-style";

type Viewport = typeof defaults.viewport;

// Outer dimensions describe the picture before it is cropped and placed.
// A relative length has no intrinsic size in a standalone image.
const pixels = { px: 1, pt: 96/72, pc: 16, in: 96, cm: 96/2.54, mm: 96/25.4, q: 96/101.6 };
function intrinsicLength(value: string | null) {
  const length = value?.trim().toLowerCase();
  if (!length || length === "auto" || length.endsWith("%")) return;
  const unit = length.match(/(px|pt|pc|in|cm|mm|q)$/)?.[1] as keyof typeof pixels | undefined;
  return unit ? Number(length.slice(0, -unit.length)) * pixels[unit] : Number(length);
}

// Express the visible viewport in drawing units. Meet adds margins, while
// slice cuts the drawing at these bounds before the picture is resized.
export function svgWindow(root: Element) {
  const width = intrinsicLength(root.getAttribute("width"));
  const height = intrinsicLength(root.getAttribute("height"));
  if ([width, height].some(n => n !== undefined && (!Number.isFinite(n) || n <= 0))) return;
  const view = root.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number);
  if (!view) return width && height
    ? { x:0, y:0, width, height, viewport:svgViewport(width, height), slice:false } : undefined;
  const [x, y, w, h] = view;
  if (view.length !== 4 || !view.every(Number.isFinite) || w <= 0 || h <= 0) return;
  // Percentage lengths use the viewBox even if some of it is clipped.
  const viewport = svgViewport(w, h);
  const aspect = root.getAttribute("preserveAspectRatio")?.trim() ?? "xMidYMid";
  if (!width || !height || aspect === "none") return { x, y, width:w, height:h, viewport, slice:false };
  const match = /^x(Min|Mid|Max)Y(Min|Mid|Max)(?:\s+(meet|slice))?$/.exec(aspect);
  if (!match) return;
  const slice = match[3] === "slice";
  const scale = (slice ? Math.max : Math.min)(width/w, height/h);
  const dx = width/scale - w, dy = height/scale - h;
  const align = ["Min", "Mid", "Max"];
  return {
    x: x - dx * align.indexOf(match[1])/2, y: y - dy * align.indexOf(match[2])/2,
    width: width/scale, height: height/scale, viewport, slice: slice && (dx < -1e-9 || dy < -1e-9),
  };
}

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
