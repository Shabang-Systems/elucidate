import type { Change, TextSteps } from "../animation";
import type { ObjectStyle, TextRun } from "../style";
import { textParts } from "../text-runs";
import { inlineReveal, stepProgress } from "./text-steps";

type Unit = { start: number; end: number; side?: "appear" | "disappear"; clock: number };

// Split at visibility and timing boundaries only. Adjacent letters with
// different colors should still travel together on a single reveal.
export function inkMotion(before: ObjectStyle, change: Change, length: number, steps?: TextSteps) {
  const target = change.style as Partial<ObjectStyle> | undefined;
  if (!target?.typography?.runs || change.show !== undefined || change.paragraphs) return;
  if (inlineReveal(change.appear) && inlineReveal(change.disappear)) return;
  const prior = textParts(before.typography?.runs, 0, length);
  const units: Unit[] = [];
  const offsets = steps?.offsets ?? [];
  let i = 0, clock = -1;
  for (const part of textParts(target.typography.runs, 0, length)) {
    for (let start = part.start; start < part.end;) {
      while (prior[i].end <= start) i++;
      while (offsets[clock + 1] <= start) clock++;
      const end = Math.min(part.end, prior[i].end, offsets[clock + 1] ?? Infinity);
      const hidden = /^#......00$/.test(prior[i].fill ?? before.fill);
      const next = /^#......00$/.test(part.fill ?? target.fill ?? before.fill);
      const side = hidden === next ? undefined : hidden ? "appear" : "disappear";
      const last = units[units.length - 1];
      if (last && last.side === side && last.clock === clock) last.end = end;
      else units.push({ start, end, side, clock });
      start = end;
    }
  }
  if (!units.some(u => u.side && !inlineReveal(change[u.side]))) return;
  return { units, offsets: [...units.map(u => u.start), length], runs: target.typography.runs };
}

export function inkPhase(unit: Unit, progress: number, steps?: TextSteps) {
  return steps && unit.clock >= 0 && unit.clock < steps.offsets.length - 1
    ? stepProgress(steps, unit.clock, progress) : progress;
}

// Keep sampled ink on the page except while that unit has a moving copy.
// Moving copies use the visible endpoint, including its original alpha.
export function inkRuns(source: TextRun[] | undefined, units: Unit[], change: Change, progress: number, steps?: TextSteps, moving?: number) {
  const runs: TextRun[] = [];
  let index = 0;
  for (const part of textParts(source, 0, units[units.length-1].end)) {
    for (let start = part.start; start < part.end;) {
      while (units[index].end <= start) index++;
      const unit = units[index];
      const end = Math.min(unit.end, part.end);
      const phase = inkPhase(unit, progress, steps);
      const hide = moving !== undefined ? moving !== index
        : unit.side && !inlineReveal(change[unit.side]) && phase > 0 && phase < 1;
      runs.push(hide ? { ...part, start, end, fill: "transparent", stroke: "transparent" } : { ...part, start, end });
      start = end;
    }
  }
  return runs;
}
