import { intersectFill } from "../media/pdf-intersection";
import type { Artwork } from "../media/pdf";
import type { Box } from "../scene";
import { defaultPath } from "../style";

function svgLength(node: Element, name: string, fallback = 0) {
  const value = node.getAttribute(name)?.trim();
  if (value == null) return fallback;
  return Number(value.replace(/px$/i, ""));
}

// Ellipses are the limiting case of a rounded rectangle. Use explicit
// quarter arcs so that both share the same editable corner tangents.
function roundedBox(x: number, y: number, w: number, h: number, rx: number, ry: number) {
  if (![x,y,w,h,rx,ry].every(Number.isFinite) || w <= 0 || h <= 0 || rx < 0 || ry < 0) return;
  if (!rx || !ry) return `M${x} ${y}h${w}v${h}h${-w}Z`;
  rx = Math.min(rx, w / 2);
  ry = Math.min(ry, h / 2);
  const arc = `A${rx} ${ry} 0 0 1 `;
  const right = x + w, bottom = y + h;
  const wide = w > 2 * rx, tall = h > 2 * ry;
  return [
    `M${x + rx} ${y}`, wide && `H${right - rx}`, `${arc}${right} ${y + ry}`,
    tall && `V${bottom - ry}`, `${arc}${right - rx} ${bottom}`,
    wide && `H${x + rx}`, `${arc}${x} ${bottom - ry}`,
    tall && `V${y + ry}`, `${arc}${x + rx} ${y}Z`,
  ].filter(Boolean).join(" ");
}

// Read only geometry. Never attach package markup to the editor DOM.
// Unsupported paint or clipping sends the entire picture to the image decoder.
export function svgPaths(node: Element, box: Box, parent: DOMMatrix, layers: Artwork[], inherited = "#000000") {
  if (["title", "desc", "metadata"].includes(node.localName)) return true;
  if (!["svg", "g", "path", "circle", "ellipse", "rect", "polygon", "polyline"].includes(node.localName)) return false;
  for (const attr of node.attributes) {
    if (attr.prefix === "xmlns" || ["xmlns","version","width","height","viewBox","preserveAspectRatio",
      "id","fill","d","transform","focusable","role"].includes(attr.name)) continue;
    if (node.localName === "rect" && ["x","y","rx","ry"].includes(attr.name)) continue;
    if (["circle","ellipse"].includes(node.localName) && ["cx","cy","r","rx","ry"].includes(attr.name)) continue;
    if (["polygon","polyline"].includes(node.localName) && attr.name === "points") continue;
    if (attr.name === "stroke" && attr.value === "none") continue;
    if (attr.name === "fill-rule" && attr.value === "nonzero") continue;
    return false;
  }
  const fill = node.getAttribute("fill") ?? inherited;
  let matrix = parent;
  if (node.hasAttribute("transform")) {
    const list = (node as SVGGraphicsElement).transform?.baseVal;
    if (!list?.numberOfItems) return false;
    for (let i = 0; i < list.numberOfItems; i++) matrix = matrix.multiply(list.getItem(i).matrix);
  }
  if (node.localName === "svg" || node.localName === "g") {
    for (const part of node.children) {
      if (part.localName === "svg" || !svgPaths(part, box, matrix, layers, fill)) return false;
    }
    return true;
  }
  if (fill === "none") return true;
  let d: string | undefined;
  if (node.localName === "rect") {
    const rx = svgLength(node, "rx", svgLength(node, "ry"));
    d = roundedBox(svgLength(node, "x"), svgLength(node, "y"), svgLength(node, "width"), svgLength(node, "height"),
      rx, svgLength(node, "ry", rx));
  } else if (node.localName === "circle" || node.localName === "ellipse") {
    const rx = svgLength(node, node.localName === "circle" ? "r" : "rx");
    const ry = node.localName === "circle" ? rx : svgLength(node, "ry");
    d = roundedBox(svgLength(node, "cx") - rx, svgLength(node, "cy") - ry, 2 * rx, 2 * ry, rx, ry);
  } else if (node.localName === "path") {
    d = node.getAttribute("d") ?? undefined;
  } else {
    const points = node.getAttribute("points")?.trim().split(/[\s,]+/).map(Number);
    if (!points || points.length < 6 || points.length % 2 || !points.every(Number.isFinite)) return false;
    d = `M${points.join(" ")}Z`;
  }
  if (!d || node.children.length || !/^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(fill)) return false;
  const nodes = intersectFill(d, false, []);
  if (nodes.length < 3) return false;
  for (const knot of nodes) {
    const { x, y } = matrix.transformPoint(knot);
    if (!(x >= -1e-7 && x <= 1.0000001 && y >= -1e-7 && y <= 1.0000001)) return false;
    knot.x = Math.min(1, Math.max(0, x));
    knot.y = Math.min(1, Math.max(0, y));
    for (const handle of [knot.handle, knot.incoming]) {
      if (!handle) continue;
      const delta = matrix.transformPoint({ ...handle, w: 0 });
      handle.x = delta.x;
      handle.y = delta.y;
    }
  }
  const color = fill.length === 4 ? fill.replace(/[\da-f]/gi, "$&$&") : fill;
  layers.push({ ...box, content: { kind: "path", tool: "pen", closed: true, nodes },
    style: { ...defaultPath, strokeWidth: 0, fill: color.toUpperCase() } });
  return true;
}
