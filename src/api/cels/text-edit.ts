import type { Animation, Change } from "../animation";
import { replaceRuns, textParts } from "../text-runs";
import type { TextRun } from "../style";
import { segments } from "../morph/fragments";
import { textOffsets } from "./text-steps";

// Map Design edits in graphemes, retaining UTF-16 coordinates in the document.
// Each gap between matching spans records its old bounds and new end.
type Replacement = { start: number; tail: number; end: number };

// Coordinates of unmatched intervals in the old and new sequences.
function editGaps(left: string[], right: string[]) {
  const gaps: {old: number; next: number; x: number; y: number}[] = [];
  let i = 0;
  while (i < left.length && left[i] === right[i]) i++;
  let a = left.length, b = right.length;
  while (a > i && b > i && left[a-1] === right[b-1]) { a--; b--; }
  let j = i, old = i, next = i;
  const record = (x: number, y: number) => {
    if (x > old || y > next) gaps.push({ old, next, x, y });
    old = x + 1;
    next = y + 1;
  };
  // Bound the common subsequence table for large pastes. A simple insertion
  // or deletion needs only the prefix and suffix above.
  const width = b - j + 1, cells = (a - i + 1) * width;
  if (i < a && j < b && cells <= 1_000_000) {
    const lengths = new Uint16Array(cells);
    for (let x = a - 1; x >= i; x--) {
      for (let y = b - 1; y >= j; y--) {
        const k = (x - i) * width + y - j;
        lengths[k] = left[x] === right[y]
          ? 1 + lengths[k + width + 1] : Math.max(lengths[k + width], lengths[k + 1]);
      }
    }
    let k = 0;
    while (i < a && j < b) {
      if (left[i] === right[j]) {
        record(i, j);
        i++;
        j++;
        k += width + 1;
      } else if (lengths[k + width] >= lengths[k + 1]) { i++; k += width; }
      else { j++; k++; }
    }
  }
  record(a, b);
  return gaps;
}

export class TextEdit {
  private readonly sources: (number | undefined)[] = [];
  private readonly gaps: Replacement[] = [];
  readonly frames = new Set<string>();

  constructor(animation: Animation, id: string, base: string, private readonly before: string, private readonly after: string) {
    for (const [key, transition] of Object.entries(animation.transitions)) {
      const patch = transition.changes[id];
      if (patch && ((patch.content as {text?: string} | undefined)?.text ?? base) === before) this.frames.add(key);
    }
    for (const [owner, frames] of Object.entries(animation.sequences)) {
      let text = base;
      for (const key of [owner, ...frames.map(f => f.id)]) {
        const patch = animation.transitions[key]?.changes[id];
        const content = patch?.content as {text?: string} | undefined;
        const target = content?.text ?? text;
        if (target === before) this.frames.add(key);
        else this.frames.delete(key);
        if (!patch?.timing?.autoReverse) text = target;
      }
    }
    if (before === after) return;
    const left = segments(before, "grapheme"), right = segments(after, "grapheme");
    for (const {old, x, y} of editGaps(left.map(g => g.segment), right.map(g => g.segment))) {
      this.gaps.push({
        start: left[old]?.index ?? before.length,
        tail: left[x]?.index ?? before.length,
        end: right[y]?.index ?? after.length,
      });
    }
    // A replacement keeps the corresponding build. Additional rows have
    // no source, so a new bullet starts visible throughout the track.
    const rows = before.split("\n"), revised = after.split("\n");
    let row = 0;
    for (const {old, next, x, y} of editGaps(rows, revised)) {
      while (row < old) this.sources.push(row++);
      for (let n = next; n < y; n++) this.sources.push(row < x ? row++ : undefined);
      row = x;
    }
    while (row < rows.length) this.sources.push(row++);
  }

  // Compare all three run lists at shared boundaries. Only the marks
  // changed by the edit can replace a matching value on another pose.
  format(current: TextRun[], before: TextRun[], after: TextRun[]) {
    const length = this.before.length;
    const source = textParts(before, 0, length), target = textParts(after, 0, length);
    const result: TextRun[] = [];
    let i = 0, j = 0;
    for (const run of textParts(current, 0, length)) {
      for (let start = run.start; start < run.end;) {
        const left = source[i], right = target[j];
        const end = Math.min(left.end, right.end, run.end);
        const part = { ...run, start, end };
        for (const key of new Set([...Object.keys(left), ...Object.keys(right)] as (keyof TextRun)[])) {
          if (key === "start" || key === "end" || left[key] === right[key] || part[key] !== left[key]) continue;
          if (right[key] === undefined) delete part[key];
          else Object.assign(part, { [key]:right[key] });
        }
        result.push(part);
        if (end === left.end) i++;
        if (end === right.end) j++;
        start = end;
      }
    }
    return replaceRuns([], 0, 0, length, result);
  }

  private boundary(at: number, opening: boolean) {
    // Insertions at either edge stay outside the original range.
    let low = 0, high = this.gaps.length;
    while (low < high) {
      const mid = (low + high) >>> 1, gap = this.gaps[mid];
      if (gap.start < at || (opening && gap.tail === at)) low = mid + 1;
      else high = mid;
    }
    const gap = this.gaps[low - 1];
    return gap ? gap.end + Math.max(0, at - gap.tail) : at;
  }

  apply(patch: Change, updateRuns: boolean) {
    const rows = patch.paragraphs;
    if (rows?.length) patch.paragraphs = this.sources.map(i => i === undefined ? 1 : rows[i] ?? 1);
    const type = (patch.style as { typography?: { runs?: TextRun[] } })?.typography;
    const holds = patch.timing?.runHolds ?? [];
    for (const snapshot of updateRuns ? [type, ...holds] : holds) {
      if (!snapshot?.runs) continue;
      snapshot.runs = snapshot.runs.flatMap(run => {
        const start = this.boundary(run.start, true), end = this.boundary(run.end, false);
        return start < end ? [{ ...run, start, end }] : [];
      });
    }
    const steps = patch.timing?.textSteps;
    if (!steps) return;
    const { offsets } = steps;
    const from = offsets[0], to = offsets[offsets.length - 1];
    const whole = patch.show !== undefined && !from && to === this.before.length;
    const start = whole ? 0 : this.boundary(from, true);
    const end = whole ? this.after.length : this.boundary(to, false);
    if (!whole && !this.gaps.some(g => g.tail > from && g.start < to)) {
      if (start !== from) steps.offsets = offsets.map(n => n + start - from);
      return;
    }
    const next = textOffsets(this.after, steps.unit, start, end);
    if (next.length < 3) delete patch.timing!.textSteps;
    else {
      steps.interval *= (offsets.length - 1) / (next.length - 1);
      steps.interval = Math.min(steps.interval, 1 / (next.length - 2));
      steps.offsets = next;
    }
  }
}
