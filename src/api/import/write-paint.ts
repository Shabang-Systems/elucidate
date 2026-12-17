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

export function writeFill(parent: Element, color: string) {
  for (const node of Array.from(parent.children)) {
    if (["noFill", "solidFill", "gradFill", "blipFill", "pattFill", "grpFill"].includes(node.localName)) node.remove();
  }
  const before = parent.localName === "spPr" ? ["xfrm", "prstGeom", "custGeom"] : ["ln"];
  if (color.endsWith("00") && color.length === 9) {
    property(parent, "noFill", before);
    return;
  }
  const fill = property(parent, "solidFill", before);
  const rgb = property(fill, "srgbClr", []);
  rgb.setAttribute("val", color.slice(1, 7));
  if (color.length === 9) {
    property(rgb, "alpha", []).setAttribute("val", String(Math.round(parseInt(color.slice(7), 16) * 100000 / 255)));
  }
}
