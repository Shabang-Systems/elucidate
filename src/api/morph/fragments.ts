/// <reference lib="es2022.intl" />
import type { Morph } from "../animation";
import type { Item } from "../../components/scene";
import type { Box } from "../scene";

export type Run = Box & { text: string; opacity: number; marker?: "start" | "end"; baseline?: number; offset?: number; positions?: number[] };
export type Fragment = { text: string; runs: Run[]; markers: Run[] };

// SVG and PDF can position a marker by its trailing edge. Geometry and
// interpolation need the same leading edge for both alignments.
export function leftAligned(run: Run): Run {
  return run.marker === "end" ? { ...run, x: run.x - run.width, marker: "start" } : run;
}

// Empty editor fields and hidden artwork have no position to interpolate from.
export function hasMoveContent(item: Item) {
  if (item.show === false || item.opacity === 0) return false;
  if (item.content?.kind !== "text") return true;
  const paragraphs = item.paragraphs;
  return item.content.text.split("\n").some((line,i) => line.trim() && paragraphs?.[i] !== 0);
}

// Unmatched outline fragments still travel with the morphing box.
export function movingRun(run: Run, origin: Box, destination: Box, t: number): Run {
  return { ...run, x: run.x + (destination.x - origin.x) * t, y: run.y + (destination.y - origin.y) * t };
}

// Keep UTF-16 offsets for DOM ranges, but never bisect an emoji or combining mark.
export function segments(text: string, granularity: "word" | "grapheme") {
  if (typeof Intl.Segmenter === "function") {
    return Array.from(new Intl.Segmenter(undefined, { granularity }).segment(text),
      ({ segment, index }) => ({ segment, index }));
  }
  const pattern = granularity === "word" ? /\S+|\s+/gu : /./gsu;
  return Array.from(text.matchAll(pattern), match => ({ segment: match[0], index: match.index! }));
}

export function matchFragments(a: string[], b: string[], morph: Morph) {
  const used = new Set<number>();
  const pairs = new Map<number, number>();
  for (const [x, y] of morph.anchors ?? []) {
    if (x in a && y in b && !pairs.has(x) && !used.has(y)) {
      pairs.set(x, y);
      used.add(y);
    }
  }
  // Pop from the end to match repeated fragments in reading order.
  const available = new Map<string, number[]>();
  if (morph.matching === "content") for (let i = b.length - 1; i >= 0; i--) {
    if (used.has(i)) continue;
    const list = available.get(b[i]);
    if (list) list.push(i);
    else available.set(b[i], [i]);
  }
  for (const [x, text] of a.entries()) {
    if (pairs.has(x) || morph.matching === "manual") continue;
    const y = morph.matching === "position" ? x : available.get(text)?.pop() ?? -1;
    if (y in b && !used.has(y)) { pairs.set(x, y); used.add(y); }
  }
  // Keep unchanged words intact, then morph the remaining substitutions in reading order.
  if (morph.mode === "morph" && morph.matching === "content") {
    let y = 0;
    for (const x of a.keys()) {
      if (pairs.has(x)) continue;
      while (used.has(y)) y++;
      if (y >= b.length) break;
      pairs.set(x, y);
      used.add(y++);
    }
  }
  const result: [number, number][] = a.map((_, i) => [i, pairs.get(i) ?? -1]);
  for (let i = 0; i < b.length; i++) if (!used.has(i)) result.push([-1, i]);
  return result;
}
