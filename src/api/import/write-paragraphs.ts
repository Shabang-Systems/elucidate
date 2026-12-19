import { officeTrackingDelta } from "./tracking";
import { listRows, softBreak } from "../list";
import { pageField } from "../page-number";
import { writePageField } from "./page-field";
import { paragraphRows } from "./paragraphs";
import { writeBullet } from "./list";
import { child, num } from "./xml";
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
  const paragraphs = Array.from(body.children).filter(p => p.localName === "p");
  const field = paragraphs.length === 1 ? child(paragraphs[0], "fld") : undefined;
  const cached = child(field, "t")?.textContent || "1";
  // Remove the width correction once per box before writing DrawingML.
  if (format && format.type.letterSpacing !== undefined) {
    const { type, scale } = format;
    const delta = officeTrackingDelta(type, text === pageField ? cached : text, scale);
    if (delta) format = { ...format, type: { ...type, letterSpacing: format.type.letterSpacing - delta } };
  }
  const lines = text.split(/[\n\u2028]/);
  const breaks = text.match(/[\n\u2028]/g) ?? [];
  if (field && field.getAttribute("type") === "slidenum" && !child(paragraphs[0], "r") &&
      paragraphs[0].getElementsByTagNameNS("*", "fld").length === 1) {
    const run = body.ownerDocument.createElementNS(field.namespaceURI, "a:r");
    run.append(...Array.from(field.children));
    field.replaceWith(run);
    if (text === pageField) return writeLine(paragraphs[0], cached, 0, format) && writePageField(paragraphs[0], field);
  }
  if (text.includes(pageField)) return false;
  if (!paragraphs.length || paragraphs.some(p => child(p, "fld"))) return false;
  // Temporarily give each continuation its own run list. This keeps run
  // boundaries local even if the edited first line changes length.
  const rows = paragraphs.flatMap(p => paragraphRows(p).map(row => ({...row, owner: p})));
  const nodes = rows.map(({ owner, before, runs }) => {
    if (!before) return owner;
    before.remove();
    const continuation = owner.cloneNode(false) as Element;
    const props = child(owner, "pPr");
    if (props) continuation.append(props.cloneNode(true));
    continuation.append(...runs);
    return continuation;
  });
  const before = nodes.map(p => Array.from(p.children).map(run => child(run, "t")?.textContent ?? "").join(""));
  const list = format?.type.bullet && format.type.bullet !== "none"
    ? listRows(text, format.type.bullet, format.type.bulletAlign) : undefined;
  const levels = lines.map((line, i) => list && breaks[i - 1] !== softBreak ? Math.min(8, line.match(/^\t*/)?.[0].length ?? 0) : 0);
  const sources = paragraphSources(before, lines.map((line, i) => line.slice(levels[i])));
  let offset = 0, item = -1;
  let previousSource: Element | undefined;
  let joined: Element | undefined;
  for (const [i, line] of lines.entries()) {
    const continuation = breaks[i - 1] === softBreak;
    if (!continuation) item++;
    const source = sources[i];
    const paragraph = nodes[source] ?? body.ownerDocument.createElementNS(paragraphs[0].namespaceURI, "a:p");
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
    const depth = levels[i];
    if (format && !continuation) {
      const { type, previous } = format;
      const changed = (type.bullet ?? "none") !== (previous?.bullet ?? "none");
      if (changed || (list && (source < 0 || previous?.size !== type.size || previous.bulletGap !== type.bulletGap ||
          previous.bulletFont !== type.bulletFont || previous.bulletAlign !== type.bulletAlign ||
          depth !== num(child(paragraph, "pPr"), "lvl")))) writeBullet(paragraph, depth, format, list?.[item]);
    }
    if (!writeLine(paragraph, line.slice(depth), offset + depth, format)) return false;
    const row = rows[source];
    if (joined && (continuation || (!list && row?.before && previousSource === row.owner))) {
      const end = child(joined, "endParaRPr") ?? null;
      joined.insertBefore(row?.before ?? body.ownerDocument.createElementNS(joined.namespaceURI, "a:br"), end);
      if (paragraph.parentElement === body) paragraph.remove();
      for (const run of Array.from(paragraph.children)) {
        if (run.localName === "r") joined.insertBefore(run, end);
      }
    } else {
      joined = paragraph;
      body.append(paragraph);
    }
    previousSource = row?.owner;
    offset += line.length + 1;
  }
  const retained = new Set(sources);
  nodes.forEach((p, i) => { if (!retained.has(i)) p.remove(); });
  return true;
}
