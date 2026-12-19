import type { TextRun } from "./style";
import { replaceRuns } from "./text-runs";
import { createSelector } from "@reduxjs/toolkit";
import type { Scene } from "./scene";
import { routeMarkers } from "./slide-route";

// Keep the macro in Org. Only the presentation layer expands the field.
export const pageField = "{{{page}}}";

// Expand fields from right to left so later rich text keeps its original
// offsets until each replacement. The first character styles the number.
export function expandPageText(text: string, runs: TextRun[] | undefined, number: number | null | undefined) {
  const value = String(number || "\u00a0");
  if (runs?.length) {
    for (let at = text.lastIndexOf(pageField); at >= 0; at = at ? text.lastIndexOf(pageField, at - 1) : -1) {
      const mark = runs.find(run => run.start <= at && at < run.end);
      runs = replaceRuns(runs, at, at + pageField.length, value.length,
        mark ? [{ ...mark, start: at, end: at + value.length }] : []);
    }
  }
  return { text: text.split(pageField).join(value), runs };
}

export function expandPageField(item: Scene["objects"][string], number: number | null | undefined) {
  const { content, style } = item;
  if (content.kind !== "text" || !content.text.includes(pageField)) return item;
  const type = style?.typography;
  const { text, runs } = expandPageText(content.text, type?.runs, number);
  const display = { ...item, content: { ...content, text } };
  if (style && type && runs !== type.runs) display.style = { ...style, typography: { ...type, runs } };
  return display;
}

export const pageNumbers = createSelector(
  [(deck: Scene) => deck.order, (deck: Scene) => routeMarkers(deck.order, deck.animation),
    (deck: Scene) => deck.animation?.slideLinks],
  (order, {start, ends}, links) => {
    const numbers = new Map<string, number>();
    if (!start) return numbers;
    const edges = Object.values(links ?? {});
    if (!edges.length) {
      for (const id of order.slice(order.indexOf(start))) {
        numbers.set(id, numbers.size + 1);
        if (ends.includes(id)) break;
      }
      return numbers;
    }
    const outgoing = new Map<string, string[]>();
    const known = new Set(order);
    for (const { from, to } of edges) {
      if (!known.has(to)) continue;
      const targets = outgoing.get(from) ?? [];
      targets.push(to);
      outgoing.set(from, targets);
    }
    // Map iteration follows insertion order, giving a breadth-first traversal.
    numbers.set(start, 1);
    for (const [id, number] of numbers) {
      if (ends.includes(id)) continue;
      for (const to of outgoing.get(id) ?? []) if (!numbers.has(to)) numbers.set(to, number + 1);
    }
    return numbers;
  },
);
