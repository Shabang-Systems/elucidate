import type { TextSteps } from "../animation";
import { segments } from "../morph/fragments";
import type { TextRun } from "../style";

// Store UTF-16 boundaries with the clock so every player uses the same breaks.
export function textOffsets(text: string, unit: TextSteps["unit"], from = 0, to = text.length) {
  const part = text.slice(from, to);
  const offsets = unit === "word" ? Array.from(part.matchAll(/\S+/gu), m => from + m.index!)
    : segments(part, "grapheme").map(({ index }) => from + index);
  if (offsets.length) offsets[0] = from;
  return [...offsets, to];
}

// Successive units overlap. The final unit must finish at the link endpoint.
export function stepProgress({ offsets, interval, backwards }: TextSteps, unit: number, p: number) {
  const last = offsets.length - 2;
  const local = p - (backwards ? last - unit : unit) * interval;
  const span = 1 - last * interval;
  return span <= 1e-9 ? Number(local >= 0) : Math.min(1, Math.max(0, local / span));
}

export function steppedRuns(before: TextRun[], after: TextRun[], steps: TextSteps, progress: number) {
  if (progress <= 0) return before;
  const { interval, offsets, backwards } = steps;
  const count = 1 + Math.floor(progress / interval + 1e-9);
  if (progress >= 1 || count >= offsets.length - 1) return after;
  const boundary = offsets[backwards ? offsets.length - 1 - count : count];
  const [left, right] = backwards ? [before, after] : [after, before];
  return [
    ...left.filter(r => r.start < boundary).map(r => ({ ...r, end: Math.min(r.end, boundary) })),
    ...right.filter(r => r.end > boundary).map(r => ({ ...r, start: Math.max(r.start, boundary) })),
  ];
}
