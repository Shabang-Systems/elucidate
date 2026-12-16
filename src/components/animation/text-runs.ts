import type { Morph } from "../../api/animation";
import { segments, type Fragment } from "../../api/morph/fragments";
import { paint } from "../../api/morph/vector";
import { defaultType } from "../../api/style";
import { measureTextHeight, textLayout, textStyle } from "../text-metrics";
import type { Item } from "../scene";

// A native layout probe resolves soft wrapping and alignment once at each end.
// Group visual runs separately from logical units, since a paragraph can wrap.
export function textRuns(item: Item, text: string, unit: Morph["unit"]) {
  const type = paint(item).typography ?? defaultType;
  const height = measureTextHeight(text, item.width, type);
  const gap = Math.max(0, item.height - height);
  const top = item.y + (type.vertical === "top" ? 0 : type.vertical === "middle" ? gap / 2 : gap);
  const probe = document.createElement("div");
  probe.className = textStyle + " invisible fixed top-0 left-0 pointer-events-none";
  Object.assign(probe.style, textLayout(type), { width: item.width + "px" });
  const node = document.createTextNode(text);
  probe.append(node);
  document.body.append(probe);
  const range = new Range();
  const fragments = new Map<number, Fragment>();
  const words = unit === "word" || unit === "custom";
  const tokens = words ? segments(text, "word") : [];
  let paragraph = 0, word = 0;
  try {
    for (const { segment, index } of segments(text, "grapheme")) {
      if (segment.includes("\n")) { paragraph++; continue; }
      while (tokens[word + 1]?.index <= index) word++;
      if (/^\s+$/u.test(segment)) continue;
      range.setStart(node, index);
      range.setEnd(node, index + segment.length);
      const rect = range.getBoundingClientRect();
      const key = unit === "textbox" ? 0 : unit === "line" ? rect.y : unit === "paragraph" ? paragraph : words ? word : index;
      const part = fragments.get(key) ?? { text: "", runs: [] };
      const last = part.runs[part.runs.length - 1];
      const x = item.x + rect.x, y = top + rect.y;
      if (last && last.y === y && Math.abs(last.x + last.width - x) < 1.5) {
        last.text += segment;
        last.width = x + rect.width - last.x;
      } else {
        part.runs.push({ x, y, width: rect.width, height: rect.height, text: segment, opacity: item.paragraphs?.[paragraph] ?? 1 });
      }
      if (last && last !== part.runs[part.runs.length - 1]) part.text += " ";
      part.text += segment;
      fragments.set(key, part);
    }
  } finally {
    probe.remove();
  }
  return { fragments: [...fragments.values()], top, height, text, item, type };
}
