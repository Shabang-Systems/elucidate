import { STRINGS } from "../assets/strings.js";
import { textTracking, type Bullet, type Typography } from "./style";

// One UTF-16 unit like a newline, but part of the same paragraph.
// Chromium needs an LF in the rendered text node to break the line.
export const softBreak = "\u2028";

export function visualLines(text: string) {
  return text.replace(/\u2028/g, "\n");
}

export function markerType(type: Typography): Typography {
  return type.bulletFont ? { ...type, font: type.bulletFont, face: "regular", fontWeight: undefined, fontWidth: undefined, letterSpacing: textTracking(type) } : type;
}

export function listRows(text: string, bullet: Bullet, align: Typography["bulletAlign"] = "auto") {
  const counters: number[] = [];
  let anchor: "start" | "end" = bullet === "number" ? "start" : "end";
  let offset = 0;
  const rows = text.split("\n").map(line => {
    const tabs = line.match(/^\t*/)?.[0] ?? "";
    const depth = tabs.length;
    counters.length = depth + 1;
    counters[depth] = (counters[depth] ?? 0) + 1;
    if (counters[depth] >= 10) anchor = "end";
    const marker = STRINGS.properties.markers[bullet].replace("{n}", String(counters[depth]));
    const start = offset + depth;
    offset += line.length + 1;
    return { tabs, marker, anchor, start, body: line.slice(depth) };
  });
  if (align !== "auto") anchor = align;
  // Keep a common decimal edge once any level needs two digits.
  for (const row of rows) row.anchor = anchor;
  return rows;
}

// Offsets refer to the editable field’s UTF-16 selection. A selection ending
// immediately after a newline leaves the next item untouched.
export function listEdit(text: string, start: number, end: number, action: "indent" | "outdent" | "enter", continuation = false) {
  const from = text.slice(0, start).lastIndexOf("\n") + 1;
  if (action === "enter") {
    const insert = continuation ? softBreak : "\n" + (text.slice(from, start).match(/^\t*/)?.[0] ?? "");
    return { from: start, to: end, insert, start: start + insert.length, end: start + insert.length };
  }
  const to = end > start && text[end - 1] === "\n" ? end - 1 : end;
  const lines = text.slice(from, to).split("\n");
  if (start === end && action === "outdent" && text[from] === "\t" && start === from) {
    return { from, to: from + 1, insert: "", start, end };
  }
  const edited = lines.map(line => action === "indent" ? "\t" + line : line.replace(/^\t/, ""));
  const insert = edited.join("\n");
  const first = edited[0].length - lines[0].length;
  return { from, to, insert, start: Math.max(from, start + first), end: end + insert.length - (to - from) };
}
