import type { Animation, Change } from "../animation";
import type { TextRun } from "../style";
import { segments } from "../morph/fragments";
import { textOffsets } from "./text-steps";

// Map Design edits in graphemes, retaining UTF-16 coordinates in the document.
// Each gap between matching spans records its old bounds and new end.
type Replacement = { start: number; tail: number; end: number };

export class TextEdit {
  private readonly gaps: Replacement[] = [];
  readonly frames = new Set<string>();

  constructor(animation: Animation, id: string, base: string, private readonly before: string, private readonly after: string) {
    const left = segments(before, "grapheme"), right = segments(after, "grapheme");
    let i = 0;
    while (i < left.length && left[i].segment === right[i]?.segment) i++;
    let a = left.length, b = right.length;
    while (a > i && b > i && left[a-1].segment === right[b-1].segment) { a--; b--; }
    let j = i, old = i, next = i;
    const record = (x: number, y: number) => {
      if (x > old || y > next) this.gaps.push({
        start: left[old]?.index ?? before.length,
        tail: left[x]?.index ?? before.length,
        end: right[y]?.index ?? after.length,
      });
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
          lengths[k] = left[x].segment === right[y].segment
            ? 1 + lengths[k + width + 1] : Math.max(lengths[k + width], lengths[k + 1]);
        }
      }
      let k = 0;
      while (i < a && j < b) {
        if (left[i].segment === right[j].segment) {
          record(i, j);
          i++;
          j++;
          k += width + 1;
        } else if (lengths[k + width] >= lengths[k + 1]) { i++; k += width; }
        else { j++; k++; }
      }
    }
    record(a, b);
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
    const type = (patch.style as { typography?: { runs?: TextRun[] } })?.typography;
    if (updateRuns && type?.runs) {
      type.runs = type.runs.flatMap(run => {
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
