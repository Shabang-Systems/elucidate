import { rowRange } from "../cels/text-steps";
import { pageField } from "../page-number";
import { child, num } from "./xml";

// A DrawingML animation addresses paragraphs. The editor addresses rows,
// except for list continuations, which share their item’s visibility.
export function paragraphRows(paragraph: Element) {
  const rows: { runs: Element[]; before?: Element }[] = [{ runs: [] }];
  for (const part of paragraph.children) {
    if (part.localName === "br") rows.push({ runs: [], before: part });
    if (part.localName === "r") rows[rows.length - 1].runs.push(part);
  }
  return rows;
}

export function paragraphDepth(props: Element | undefined) {
  return Math.max(0, Math.min(8, Math.trunc(num(props, "lvl"))));
}

// DrawingML stores list levels outside the text and uses the cached value
// of a field. Keep only the spans whose length changes in the editor.
type Replacement = { at: number; length: number; size: number };
export type TextPositions = { rows: number[]; replacements: Replacement[] };

export function textPositions(body: Element, list: boolean): TextPositions {
  const rows = [0], replacements: Replacement[] = [];
  let at = 0, row = 0;
  for (const p of body.children) {
    if (p.localName !== "p") continue;
    const level = list ? paragraphDepth(child(p, "pPr")) : 0;
    if (level) replacements.push({ at, length: 0, size: level });
    for (const part of p.children) {
      if (part.localName === "br") {
        if (!list) row++;
        at++;
      }
      const value = child(part, "t")?.textContent ?? "";
      if (part.getAttribute("type") === "slidenum") {
        replacements.push({ at, length: value.length, size: pageField.length });
      } else if (!list) row += value.split("\n").length - 1;
      at += value.length;
    }
    at++;
    rows.push(++row);
  }
  return { rows, replacements };
}

// Map both boundaries of a half-open range. A field stays atomic, and
// an indent at the end boundary belongs to the following paragraph.
function characterOffset(positions: TextPositions | undefined, offset: number, end: boolean) {
  let delta = 0;
  for (const span of positions?.replacements ?? []) {
    if (offset < span.at || (end && offset === span.at)) break;
    if (offset < span.at + span.length) return span.at + delta + (end ? span.size : 0);
    delta += span.size - span.length;
  }
  return offset + delta;
}

export function characterSpan(range: Element, positions: TextPositions | undefined, length: number): [number, number] {
  // Character ends are exclusive. Check for an empty selection before
  // expanding fields, where both boundaries can fall inside one number.
  const start = num(range, "st"), end = num(range, "end");
  const from = Math.min(length, Math.max(0, characterOffset(positions, start, false)));
  if (end <= start) return [from, from];
  return [from, Math.min(length, characterOffset(positions, end, true))];
}

export function paragraphSpan(range: Element, positions: TextPositions | undefined, rows: string[]): [number, number] {
  const count = rows.length;
  if (range.localName === "charRg") {
    // Visibility belongs to rows. Count a paragraph separator with the
    // preceding row so a selection ending there leaves the next row alone.
    const text = rows.join("\n");
    const [from, to] = characterSpan(range, positions, text.length);
    if (from >= to) return [count, count];
    const start = text.slice(0, from).split("\n").length - 1;
    return [start, start + text.slice(from, to - 1).split("\n").length];
  }
  const offsets = positions?.rows;
  const from = num(range, "st"), to = num(range, "end") + 1;
  return offsets ? [offsets[from] ?? count, offsets[to] ?? count] : [from, Math.min(count, to)];
}

export function textBuildSpan(range: Element | undefined, positions: TextPositions | undefined, text: string): [number, number] {
  if (!range) return [0, text.length];
  if (range.localName === "charRg") return characterSpan(range, positions, text.length);
  const rows = text.split("\n");
  return rowRange(rows, ...paragraphSpan(range, positions, rows));
}
