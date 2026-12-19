import { intersectFill } from "../media/pdf-intersection";
import type { Artwork } from "../media/pdf";
import type { Box } from "../scene";
import { defaultPath } from "../style";

// Read only geometry. Never attach package markup to the editor DOM.
// Unsupported paint or clipping sends the entire picture to the image decoder.
export function svgPaths(node: Element, box: Box, parent: DOMMatrix, layers: Artwork[], inherited = "#000000") {
  if (["title", "desc", "metadata"].includes(node.localName)) return true;
  if (!["svg", "g", "path"].includes(node.localName)) return false;
  for (const attr of node.attributes) {
    if (attr.prefix === "xmlns" || ["xmlns","version","width","height","viewBox","preserveAspectRatio",
      "id","fill","d","transform","focusable","role"].includes(attr.name)) continue;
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
  if (node.localName !== "path") {
    for (const part of node.children) {
      if (part.localName === "svg" || !svgPaths(part, box, matrix, layers, fill)) return false;
    }
    return true;
  }
  if (fill === "none") return true;
  const d = node.getAttribute("d");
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
