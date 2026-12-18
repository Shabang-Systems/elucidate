import type { Morph } from "../../api/animation";
import { segments, type Fragment } from "../../api/morph/fragments";
import { paint } from "../../api/morph/vector";
import { listRows } from "../../api/list";
import { defaultType } from "../../api/style";
import { measureTextHeight, renderRuns, textLayout, textStyle } from "../text-metrics";
import type { Item } from "../scene";

// A native layout probe resolves soft wrapping and alignment once at each end.
// Group visual runs separately from logical units, since a paragraph can wrap.
export function textRuns(item: Item, text: string, unit: Morph["unit"], positioned = false) {
  const type = paint(item).typography ?? defaultType;
  const height = measureTextHeight(text, item.width, type);
  const gap = Math.max(0, item.height - height);
  const top = item.y + (type.vertical === "top" ? 0 : type.vertical === "middle" ? gap / 2 : gap);
  const probe = document.createElement("div");
  probe.className = textStyle + " invisible fixed top-0 left-0 pointer-events-none";
  Object.assign(probe.style, textLayout(type), { width: item.width + "px" });
  // WKWebView can include the preceding newline in a range's first glyph.
  // Separate blocks keep each hard break outside the measured text node.
  let offset = 0;
  const nodes = text.split("\n").flatMap(line => {
    const block = document.createElement("div");
    probe.append(block);
    const spans = renderRuns(block, line || "\u200b", type, offset);
    const pieces = spans.map(span => {
      const node = span.firstChild as Text;
      const start = offset;
      offset += node.length;
      return { node, start };
    });
    if (line) offset++;
    return pieces;
  });
  document.body.append(probe);
  const range = new Range();
  range.setStart(nodes[0].node, 0);
  range.collapse(true);
  const inset = range.getBoundingClientRect().top;
  const lineHeight = type.size * type.lineHeight / 100;
  const fragments = new Map<number, Fragment>();
  const words = unit === "word" || unit === "custom";
  const tokens = words ? segments(text, "word") : [];
  const rows = type.bullet && type.bullet !== "none" ? listRows(text, type.bullet) : [];
  let paragraph = 0, piece = 0, word = 0, marked = -1;
  try {
    for (const { segment, index } of segments(text, "grapheme")) {
      if (segment.includes("\n")) {
        paragraph++;
        continue;
      }
      while (tokens[word + 1]?.index <= index) word++;
      if (/^\s+$/u.test(segment) && !(positioned && segment === " ")) continue;
      while (nodes[piece + 1]?.start <= index) piece++;
      const { node, start } = nodes[piece];
      range.setStart(node, index - start);
      range.setEnd(node, Math.min(node.length, index - start + segment.length));
      const rect = range.getBoundingClientRect();
      const key = unit === "textbox" ? 0 : unit === "line" ? rect.y : unit === "paragraph" ? paragraph : words ? word : index;
      const part: Fragment = fragments.get(key) ?? { text: "", runs: [], markers: [] };
      const last = part.runs[part.runs.length - 1];
      const x = item.x + rect.x, y = top + rect.y - inset;
      // Keep the marker with its first visible word without changing text matching or manual indices.
      if (rows[paragraph] && marked !== paragraph) {
        marked = paragraph;
        const { marker: text, anchor } = rows[paragraph];
        const inset = (type.bulletGap ?? type.size / 2) + (anchor === "start" ? type.size : 0);
        part.markers.push({ x: x - inset, y, width: type.size, height: lineHeight,
          text, marker: anchor, opacity: item.paragraphs?.[paragraph] ?? 1 });
      }
      if (last && last.offset === start && last.y === y && (positioned || Math.abs(last.x + last.width - x) < 1.5)) {
        last.positions?.push(x);
        last.text += segment;
        last.width = x + rect.width - last.x;
      } else {
        part.runs.push({ x, y, ...(positioned && {positions:[x]}), offset: start, width: rect.width, height: lineHeight, text: segment, opacity: item.paragraphs?.[paragraph] ?? 1 });
      }
      if (last && /\s/.test(text[index - 1])) part.text += " ";
      part.text += segment;
      fragments.set(key, part);
    }
  } finally {
    probe.remove();
  }
  return Array.from(fragments, ([index, fragment]) => ({ ...fragment, index }));
}
