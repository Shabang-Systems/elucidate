import { defaults, paintPath } from "./svg-paint";
import type { Artwork } from "../media/pdf";
import type { Box } from "../scene";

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
export async function svgPaths(node: Element, box: Box, parent: DOMMatrix, layers: Artwork[], inherited = defaults): Promise<boolean> {
  if (["title", "desc", "metadata"].includes(node.localName)) return true;
  if (!["svg", "g", "path", "line", "circle", "ellipse", "rect", "polygon", "polyline"].includes(node.localName)) return false;
  for (const attr of node.attributes) {
    if (attr.prefix === "xmlns" || ["xmlns","version","width","height","viewBox","preserveAspectRatio",
      "id","fill","d","transform","focusable","role"].includes(attr.name)) continue;
    if (node.localName === "rect" && ["x","y","rx","ry"].includes(attr.name)) continue;
    if (["circle","ellipse"].includes(node.localName) && ["cx","cy","r","rx","ry"].includes(attr.name)) continue;
    if (["polygon","polyline"].includes(node.localName) && attr.name === "points") continue;
    if (node.localName === "line" && ["x1","x2","y1","y2"].includes(attr.name)) continue;
    if (["stroke","stroke-width","stroke-linecap","stroke-linejoin","stroke-miterlimit"].includes(attr.name)) continue;
    if (attr.name === "fill-rule" && attr.value === "nonzero") continue;
    return false;
  }
  const paint = {
    fill: node.getAttribute("fill") ?? inherited.fill,
    stroke: node.getAttribute("stroke") ?? inherited.stroke,
    width: svgLength(node, "stroke-width", inherited.width),
    cap: node.getAttribute("stroke-linecap") ?? inherited.cap,
    join: node.getAttribute("stroke-linejoin") ?? inherited.join,
    miter: svgLength(node, "stroke-miterlimit", inherited.miter),
  };
  let matrix = parent;
  if (node.hasAttribute("transform")) {
    const list = (node as SVGGraphicsElement).transform?.baseVal;
    if (!list?.numberOfItems) return false;
    for (let i = 0; i < list.numberOfItems; i++) matrix = matrix.multiply(list.getItem(i).matrix);
  }
  if (node.localName === "svg" || node.localName === "g") {
    for (const part of node.children) {
      if (part.localName === "svg" || !await svgPaths(part, box, matrix, layers, paint)) return false;
    }
    return true;
  }
  if (node.children.length) return false;
  const source = { box, matrix, paint, layers, kind: node.localName };
  if (node.localName === "rect") {
    const rx = svgLength(node, "rx", svgLength(node, "ry"));
    return paintPath(source, roundedBox(svgLength(node, "x"), svgLength(node, "y"), svgLength(node, "width"), svgLength(node, "height"),
      rx, svgLength(node, "ry", rx)));
  } else if (node.localName === "circle" || node.localName === "ellipse") {
    const rx = svgLength(node, node.localName === "circle" ? "r" : "rx");
    const ry = node.localName === "circle" ? rx : svgLength(node, "ry");
    return paintPath(source, roundedBox(svgLength(node, "cx") - rx, svgLength(node, "cy") - ry, 2 * rx, 2 * ry, rx, ry));
  } else if (node.localName === "line") {
    const coords = ["x1","y1","x2","y2"].map(key => svgLength(node, key));
    if (!coords.every(Number.isFinite)) return false;
    return paintPath(source, `M${coords.join(" ")}`);
  } else if (node.localName === "path") {
    return paintPath(source, node.getAttribute("d"));
  } else {
    const points = node.getAttribute("points")?.trim().split(/[\s,]+/).map(Number);
    if (!points || points.length < 4 || points.length % 2 || !points.every(Number.isFinite)) return false;
    return paintPath(source, `M${points.join(" ")}${node.localName === "polygon" ? "Z" : ""}`);
  }
}
