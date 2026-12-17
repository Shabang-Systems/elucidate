import { child } from "./xml";
import { property } from "./write-paint";
import { writeLine, type Lettering } from "./write-text";

// Keep untouched suffix paragraphs attached to their original formatting,
// including when a line is inserted before a hyperlink or a numbered list.
export function paragraphSources(before: string[], after: string[]) {
  let left = 0, oldEnd = before.length, newEnd = after.length;
  while (left < oldEnd && left < newEnd && before[left] === after[left]) left++;
  while (left < oldEnd && left < newEnd && before[oldEnd - 1] === after[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }
  return after.map((_, index) => index >= newEnd ? oldEnd + index - newEnd : index < oldEnd ? index : -1);
}

export function writeParagraphs(body: Element, text: string, format?: Lettering) {
  const lines = text.split("\n");
  const nodes = Array.from(body.children).filter(p => p.localName === "p");
  if (!nodes.length || nodes.some(p => child(p, "fld") || child(p, "br"))) return false;
  const before = nodes.map(p => Array.from(p.children).map(run => child(run, "t")?.textContent ?? "").join(""));
  const sources = paragraphSources(before, lines);
  let offset = 0;
  for (const [i, line] of lines.entries()) {
    const source = sources[i];
    const paragraph = nodes[source] ?? body.ownerDocument.createElementNS(nodes[0].namespaceURI, "a:p");
    if (source < 0) {
      const adjacent = nodes[Math.min(nodes.length - 1, Math.max(0, i - 1))];
      const props = child(adjacent, "pPr");
      if (props) paragraph.append(props.cloneNode(true));
      const run = child(child(adjacent, "r"), "rPr");
      if (run && line) {
        const r = property(paragraph, "r", ["pPr"]);
        const style = run.cloneNode(true) as Element;
        child(style, "hlinkClick")?.remove();
        child(style, "hlinkMouseOver")?.remove();
        r.append(style);
        property(r, "t", ["rPr"]);
      }
    }
    if (!writeLine(paragraph, line, offset, format)) return false;
    body.append(paragraph);
    offset += line.length + 1;
  }
  const retained = new Set(sources);
  nodes.forEach((p, i) => { if (!retained.has(i)) p.remove(); });
  return true;
}
