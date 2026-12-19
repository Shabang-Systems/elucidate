import { emojiPresentation } from "../../api/text-format";
import type { Morph } from "../../api/animation";
import { segments, type Fragment } from "../../api/morph/fragments";
import { paint } from "../../api/morph/vector";
import { listRows, markerType } from "../../api/list";
import { defaultType } from "../../api/style";
import { fontFace, lineProbe, measureMarkerWidth, measureTextHeight, renderRuns, textLayout, textStyle } from "../text-metrics";
import type { Item } from "../scene";

// A native layout probe resolves soft wrapping and alignment once at each end.
// Group visual runs separately from logical units, since a paragraph can wrap.
export function textRuns(item: Item, text: string, unit: Morph["unit"] | number[], positioned = false) {
  const type = paint(item).typography ?? defaultType;
  const height = measureTextHeight(text, item.width, type);
  const gap = Math.max(0, item.height - height);
  const top = item.y + (type.vertical === "top" ? 0 : type.vertical === "middle" ? gap / 2 : gap);
  const probe = document.createElement("div");
  probe.className = textStyle + " invisible fixed top-0 left-0 pointer-events-none";
  Object.assign(probe.style, textLayout(type), { width: item.width + "px" });
  const mixed = emojiPresentation.test(text) || type.runs?.some(r => r.size || r.font || r.bold !== undefined || r.italic !== undefined);
  const rows = type.bullet && type.bullet !== "none" ? listRows(text, type.bullet, type.bulletAlign) : [];
  const base = (mixed || rows.length) && lineProbe(probe);
  const markerProbe = rows.length && type.bulletFont && lineProbe(probe, fontFace(markerType(type)));
  const probes = new Map<string, ReturnType<typeof lineProbe>>();
  // Separate blocks keep preceding newlines outside WebKit's first glyph range.
  let offset = 0;
  const nodes = text.split("\n").flatMap(line => {
    const block = document.createElement("div");
    probe.append(block);
    const spans = renderRuns(block, line || "\u200b", type, offset);
    const pieces = spans.map(span => {
      const node = span.firstChild as Text;
      const start = offset;
      offset += node.length;
      const key = mixed ? span.style.cssText : "";
      if (mixed && !probes.has(key)) probes.set(key, lineProbe(probe, span.style));
      return { node, start, key };
    });
    if (line) offset++;
    return pieces;
  });
  document.body.append(probe);
  const range = new Range();
  range.setStart(nodes[0].node, 0);
  range.collapse(true);
  const normal = base ? base() : {
    inset: range.getBoundingClientRect().top, lift: 0, baseline: 0, height: type.size * type.lineHeight / 100,
  };
  const markerBox = markerProbe ? markerProbe() : normal;
  const metrics = new Map(Array.from(probes, ([key, measure]) => [key, measure()]));
  const fragments = new Map<number, Fragment & { paragraph: number }>();
  const words = unit === "word" || unit === "custom";
  const tokens = words ? segments(text, "word") : [];
  const widths = new Map<string, number>();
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
      const metric = metrics.get(nodes[piece].key) ?? normal;
      const y = top + rect.y - metric.inset;
      const baseline = y + metric.baseline + metric.lift;
      // Stored text steps use UTF-16 starts, including punctuation and
      // whitespace. Keep unchanging rows outside the active range separate.
      if (Array.isArray(unit)) {
        if (index < unit[0] || index >= unit[unit.length - 1]) continue;
        while (unit[word + 1] <= index) word++;
      }
      const key = Array.isArray(unit) || words ? word : unit === "textbox" ? 0 :
        unit === "line" ? Math.round(baseline * 8) : unit === "paragraph" ? paragraph : index;
      const part = fragments.get(key) ?? { paragraph, text: "", runs: [], markers: [] };
      const last = part.runs[part.runs.length - 1];
      const x = item.x + rect.x;
      // Keep the marker with its first visible word without changing text matching or manual indices.
      if (rows[paragraph] && marked !== paragraph) {
        marked = paragraph;
        const { marker: text, anchor } = rows[paragraph];
        const inset = (type.bulletGap ?? type.size / 2) + (anchor === "start" ? type.size : 0);
        const width = widths.get(text) ?? measureMarkerWidth(type, text);
        widths.set(text, width);
        part.markers.push({ x: x - inset, y: baseline - markerBox.baseline, width, height: markerBox.height,
          text, marker: anchor, offset: rows[paragraph].start, baseline: markerBox.baseline, opacity: item.paragraphs?.[paragraph] ?? 1 });
      }
      if (last && last.offset === start && last.y === y && (positioned || Math.abs(last.x + last.width - x) < 1.5)) {
        last.positions?.push(x);
        last.text += segment;
        last.width = x + rect.width - last.x;
      } else {
        part.runs.push({ x, y, ...(positioned && {positions:[x]}), offset: start, width: rect.width, height: metric.height, text: segment, opacity: item.paragraphs?.[paragraph] ?? 1 });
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
