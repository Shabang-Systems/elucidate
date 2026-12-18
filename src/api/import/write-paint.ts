import type { Gradient } from "../style";
import { gradientAngle, gradientStops } from "../gradient";
import { child } from "./xml";

// DrawingML properties have a schema order. Insert missing properties before
// later siblings without replacing hyperlinks, effects or extension records.
export function property(parent: Element, name: string, preceding: string[]) {
  const present = child(parent, name);
  if (present) return present;
  const next = Array.from(parent.children).find(element => !preceding.includes(element.localName));
  const value = name === "bg" || name === "bgPr"
    ? parent.ownerDocument.createElementNS(parent.namespaceURI, "p:" + name)
    : parent.ownerDocument.createElementNS("http://schemas.openxmlformats.org/drawingml/2006/main", "a:" + name);
  parent.insertBefore(value, next ?? null);
  return value;
}

export function writeFill(parent: Element, color: string, gradient?: Gradient) {
  for (const node of Array.from(parent.children)) {
    if (["noFill", "solidFill", "gradFill", "blipFill", "pattFill", "grpFill"].includes(node.localName)) node.remove();
  }
  const before = parent.localName === "tcPr" ? ["lnL","lnR","lnT","lnB","lnTlToBr","lnBlToTr","cell3D"] :
    parent.localName === "spPr" ? ["xfrm", "prstGeom", "custGeom"] : ["ln"];
  if (gradient && gradient.kind !== "none") {
    const fill = property(parent, "gradFill", before);
    const stops = property(fill, "gsLst", []);
    for (const stop of gradientStops(color, gradient)) {
      const node = stops.ownerDocument.createElementNS(stops.namespaceURI, "a:gs");
      node.setAttribute("pos", String(Math.round(stop.offset * 100000)));
      writeColor(node, stop.color);
      stops.append(node);
    }
    if (gradient.kind === "radial") {
      const path = property(fill, "path", ["gsLst"]);
      path.setAttribute("path", "circle");
      const center = property(path, "fillToRect", []);
      const edges = ["l", "t", "r", "b"];
      for (const edge of edges) center.setAttribute(edge, "50000");
      if (gradient.ellipse) {
        const [x, y, rx, ry] = gradient.ellipse;
        const tile = property(fill, "tileRect", ["gsLst", "path"]);
        const margins = [x-rx, y-ry, 1-x-rx, 1-y-ry];
        edges.forEach((edge, i) => tile.setAttribute(edge, String(Math.round(margins[i] * 100000))));
      }
    } else {
      const line = property(fill, "lin", ["gsLst"]);
      const angle = Math.round(gradientAngle(gradient) * 60000);
      line.setAttribute("ang", String((angle % 21600000 + 21600000) % 21600000));
      line.setAttribute("scaled", gradient.scaled === false ? "0" : "1");
    }
    return;
  }
  // A transparent stroke still has editable color and width, and its
  // geometry affects edge antialiasing when the shape is scaled.
  const stroke = parent.localName === "ln" && Number(parent.getAttribute("w")) > 0;
  if (!stroke && color.endsWith("00") && color.length === 9) {
    property(parent, "noFill", before);
    return;
  }
  const fill = property(parent, "solidFill", before);
  writeColor(fill, color);
}

function writeColor(fill: Element, color: string) {
  const rgb = property(fill, "srgbClr", []);
  rgb.setAttribute("val", color.slice(1, 7));
  if (color.length === 9) {
    property(rgb, "alpha", []).setAttribute("val", String(Math.round(parseInt(color.slice(7), 16) * 100000 / 255)));
  }
}
