import { child } from "./xml";
import type { placement } from "./placement";

export type Revision = { box?: ReturnType<typeof placement>; text?: string };

export function writeShape(shape: Element, change: Revision) {
  if (change.box) {
    const box = change.box;
    const props = child(shape, "spPr");
    if (!props) return false;
    const drawing = "http://schemas.openxmlformats.org/drawingml/2006/main";
    const element = (name: string) => shape.ownerDocument!.createElementNS(drawing, "a:" + name);
    const transform = child(props, "xfrm") ?? element("xfrm");
    const offset = child(transform, "off") ?? element("off");
    const extent = child(transform, "ext") ?? element("ext");
    if (!transform.parentNode) props.prepend(transform);
    if (!offset.parentNode) transform.prepend(offset);
    if (!extent.parentNode) transform.append(extent);
    offset.setAttribute("x", String(box.x));
    offset.setAttribute("y", String(box.y));
    extent.setAttribute("cx", String(box.width));
    extent.setAttribute("cy", String(box.height));
    if (box.rotation || transform.hasAttribute("rot")) transform.setAttribute("rot", String(box.rotation));
  }
  if (change.text === undefined) return true;
  const body = child(shape,"txBody");
  if (!body) return false;
  const lines = change.text.split("\n");
  const paragraphs = Array.from(body.children).filter(p=>p.localName==="p");
  if (lines.length!==paragraphs.length) return false;
  for (const [i,p] of paragraphs.entries()) {
    const runs = Array.from(p.getElementsByTagNameNS("*","t"));
    if (!runs.length && lines[i]) return false;
    let start = 0;
    for (const [j,run] of runs.entries()) {
      const end = j===runs.length-1 ? lines[i].length : start+(run.textContent?.length ?? 0);
      run.textContent = lines[i].slice(start,end);
      start=end;
    }
  }
  return true;
}
