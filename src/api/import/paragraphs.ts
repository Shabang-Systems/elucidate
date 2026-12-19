import { child, num } from "./xml";

// A DrawingML animation addresses paragraphs. The editor addresses rows,
// including empty rows between consecutive manual breaks.
export function paragraphRows(paragraph: Element) {
  const rows: { runs: Element[]; before?: Element }[] = [{ runs: [] }];
  for (const part of paragraph.children) {
    if (part.localName === "br") rows.push({ runs: [], before: part });
    if (part.localName === "r") rows[rows.length - 1].runs.push(part);
  }
  return rows;
}

export function paragraphOffsets(body: Element) {
  const offsets = [0];
  for (const p of body.children) {
    if (p.localName !== "p") continue;
    const rows = paragraphRows(p);
    const embedded = rows.flatMap(row => row.runs).reduce((count, run) =>
      count + (child(run, "t")?.textContent?.split("\n").length ?? 1) - 1, 0);
    offsets.push(offsets[offsets.length - 1] + rows.length + embedded);
  }
  return offsets;
}

export function paragraphSpan(range: Element, offsets: number[] | undefined, count: number) {
  const from = num(range, "st"), to = num(range, "end") + 1;
  return offsets ? [offsets[from] ?? count, offsets[to] ?? count] : [from, Math.min(count, to)];
}
