import { textParts } from "../text-runs";
import type { Change, TextSteps } from "../animation";
import { segments } from "../morph/fragments";
import type { ObjectStyle, TextRun } from "../style";

// The newline before the first affected row belongs to the preceding row.
export function rowRange(rows: string[], first: number, limit: number): [number, number] {
  return [rows.slice(0, first).join("\n").length + Number(first > 0), rows.slice(0, limit).join("\n").length];
}

// Store UTF-16 boundaries with the clock so every player uses the same breaks.
export function textOffsets(text: string, unit: TextSteps["unit"], from = 0, to = text.length) {
  const part = text.slice(from, to);
  const offsets = unit === "word" ? Array.from(part.matchAll(/\S+/gu), m => from + m.index!)
    : segments(part, "grapheme").filter(({ segment }) => !/^[\r\n]+$/.test(segment)).map(({ index }) => from + index);
  if (offsets.length) offsets[0] = from;
  return [...offsets, to];
}

// The clock stores only starts and one final end. Gaps inherit the
// preceding unit's clock but have no style change to apply.
export function spanOffsets(text: string, unit: TextSteps["unit"], spans: {start: number; end: number}[], steps?: TextSteps) {
  const starts: number[] = [];
  let limit = 0;
  const from = steps?.offsets[0] ?? 0;
  const to = steps ? steps.offsets[steps.offsets.length - 1] : text.length;
  for (const span of spans) {
    const start = Math.max(span.start, from), end = Math.min(span.end, to);
    if (start >= end) continue;
    const offsets = textOffsets(text, unit, start, end);
    if (offsets.length < 2) continue;
    for (let i = 0; i < offsets.length - 1; i++) starts.push(offsets[i]);
    limit = end;
  }
  return [...starts, limit];
}

// Keep a sampled fade editable when the user adds a keyframe.
export function mixInkAlpha(from: string, to: string, p: number) {
  if (p <= 0) return from;
  if (p >= 1) return to;
  const a = from.length === 9 ? parseInt(from.slice(7), 16) : 255;
  const b = to.length === 9 ? parseInt(to.slice(7), 16) : 255;
  return to.slice(0, 7) + Math.round(a * (1-p) + b * p).toString(16).padStart(2, "0").toUpperCase();
}

// Successive units overlap. The final unit must finish at the link endpoint.
export function stepProgress({ offsets, interval, backwards }: TextSteps, unit: number, p: number, range?: TextSteps["fadeRange"]) {
  const last = offsets.length - 2;
  const start = (backwards ? last - unit : unit) * interval;
  const span = 1 - last * interval;
  // Inline colors already contain the alpha at each cut. Interpolate
  // between them only while this unit is active within the saved range.
  if (!range) return span <= 1e-9 ? Number(p >= start) : Math.min(1, Math.max(0, (p-start) / span));
  const [lo, hi] = range;
  const from = Math.max(start, lo), to = Math.min(start + span, hi);
  const time = lo + (hi-lo) * p;
  return to - from <= 1e-9 ? Number(time >= start) : Math.min(1, Math.max(0, (time-from) / (to-from)));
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

export function inlineReveal(effect?: string) {
  return !effect || effect === "fade" || effect === "instant" || effect === "typewriter";
}

// A gradient has no single colour to mix. Keep its fade separate from
// the flat fallback colour used for editable browser text.
export type RevealedRun = TextRun & { gradientOpacity?: number };

// Keep the native line boxes, kerning and marker gutter throughout a reveal.
// The sampled color spans are transient and never enter the saved typography.
export function revealRuns(text: string, style: ObjectStyle, before: number[] | undefined,
  change: Change, steps: TextSteps, progress: number, movingUnit?: number) {
  const runs: RevealedRun[] = [];
  const offsets = steps.offsets;
  let unit = -1, row = 0, newline = text.indexOf("\n");
  for (const part of textParts(style.typography?.runs, 0, text.length)) {
    for (let start = part.start; start < part.end;) {
      while (offsets[unit + 1] <= start) unit++;
      if (newline >= 0 && start > newline) {
        row++;
        newline = text.indexOf("\n", start);
      }
      const end = Math.min(part.end, offsets[unit + 1] ?? Infinity, newline < 0 ? Infinity : newline + 1);
      const from = change.paragraphs ? before?.[row] ?? 1 : Number(change.show === false);
      const to = change.paragraphs ? change.paragraphs[row] ?? 1 : Number(change.show !== false);
      const effect = to < from ? change.disappear : change.appear;
      const timed = unit >= 0 && unit < offsets.length - 1;
      const local = timed ? stepProgress(steps, unit, progress) : progress;
      const phase = effect === "instant" || effect === "typewriter" ? Number(local >= .5) : local;
      let alpha = from + (to - from) * phase;
      // Moving units get their own transform. Keep settled units in one layer.
      if (movingUnit !== undefined) alpha = Number(unit === movingUnit && from !== to);
      else if (timed && !inlineReveal(effect)
        && from !== to && local > 0 && local < 1) alpha = 0;
      const run: RevealedRun = { ...part, start, end };
      if (alpha < 1) {
        if (alpha > 0 && !part.fill) run.gradientOpacity = alpha;
        for (const key of ["fill", "stroke"] as const) {
          if (key === "stroke" && !(part.strokeWidth ?? style.strokeWidth)) continue;
          run[key] = alpha <= 0 ? "transparent" : `color-mix(in srgb, ${part[key] ?? style[key]} ${alpha * 100}%, transparent)`;
        }
      }
      runs.push(run);
      start = end;
    }
  }
  return runs;
}
