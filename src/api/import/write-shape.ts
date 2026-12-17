import { writeLine, type Lettering } from "./write-text";
import { property, writeFill } from "./write-paint";
import { child } from "./xml";
import type { placement } from "./placement";

export type Revision = { box?: ReturnType<typeof placement>; text?: string; lettering?: Lettering; fill?: string; stroke?: string; weight?: number };

export function writeShape(shape: Element, change: Revision) {
  const props = child(shape, "spPr");
  if (!props) return false;
  if (change.fill) writeFill(props, change.fill);
  if (change.stroke || change.weight !== undefined) {
    const line = property(props, "ln", ["xfrm", "prstGeom", "custGeom", "solidFill", "gradFill", "noFill", "pattFill", "blipFill", "grpFill"]);
    if (change.stroke) writeFill(line, change.stroke);
    if (change.weight !== undefined) line.setAttribute("w", String(change.weight));
  }
  if (change.box) {
    const box = change.box;
    const transform = property(props, "xfrm", []);
    const offset = property(transform, "off", []);
    const extent = property(transform, "ext", ["off"]);
    offset.setAttribute("x", String(box.x));
    offset.setAttribute("y", String(box.y));
    extent.setAttribute("cx", String(box.width));
    extent.setAttribute("cy", String(box.height));
    if (box.rotation || transform.hasAttribute("rot")) transform.setAttribute("rot", String(box.rotation));
  }
  if (change.text === undefined) return true;
  const body = child(shape,"txBody");
  if (!body) return false;
  // Edited runs already carry their effective point size. PowerPoint would
  // apply the original fitting reduction a second time when reopening.
  if (change.lettering) {
    const bodyProps = child(body, "bodyPr");
    const fit = child(bodyProps, "normAutofit");
    if (fit) fit.replaceWith(body.ownerDocument.createElementNS(fit.namespaceURI, "a:noAutofit"));
  }
  const lines = change.text.split("\n");
  const paragraphs = Array.from(body.children).filter(p=>p.localName==="p");
  if (lines.length!==paragraphs.length) return false;
  let offset = 0;
  for (const [i, paragraph] of paragraphs.entries()) {
    if (!writeLine(paragraph, lines[i], offset, change.lettering)) return false;
    offset += lines[i].length + 1;
  }
  return true;
}
