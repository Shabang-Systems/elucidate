import type { Animation, Change } from "../animation";
import type { TextRun } from "../style";
import { segments } from "../morph/fragments";
import { textOffsets } from "./text-steps";

// Design replaces one interval of the visible wording. Anchor both ends to
// unchanged graphemes and keep UTF-16 offsets for the editor and player.
export class TextEdit {
  private readonly start: number;
  private readonly tail: number;
  private readonly end: number;
  readonly frames = new Set<string>();

  constructor(animation: Animation, id: string, base: string, private readonly before: string, private readonly after: string) {
    const left = segments(before, "grapheme"), right = segments(after, "grapheme");
    let i = 0;
    while (i < left.length && left[i].segment === right[i]?.segment) i++;
    this.start = left[i]?.index ?? before.length;
    let a = left.length, b = right.length;
    while (a > i && b > i && left[a-1].segment === right[b-1].segment) { a--; b--; }
    this.tail = left[a]?.index ?? before.length;
    this.end = right[b]?.index ?? after.length;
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

  private span(from: number, to: number) {
    const shift = this.end - this.tail;
    const start = from >= this.tail ? from + shift : from <= this.start ? from : this.end;
    const end = to <= this.start ? to : to >= this.tail ? to + shift : this.end;
    return [start, end];
  }

  apply(patch: Change, updateRuns: boolean) {
    const type = (patch.style as { typography?: { runs?: TextRun[] } })?.typography;
    if (updateRuns && type?.runs) {
      type.runs = type.runs.flatMap(run => {
        const [start, end] = this.span(run.start, run.end);
        return start < end ? [{ ...run, start, end }] : [];
      });
    }
    const steps = patch.timing?.textSteps;
    if (!steps) return;
    const { offsets } = steps;
    const from = offsets[0], to = offsets[offsets.length - 1];
    const whole = patch.show !== undefined && !from && to === this.before.length;
    if (!whole && to <= this.start) return;
    if (!whole && from >= this.tail) {
      steps.offsets = offsets.map(n => n + this.end - this.tail);
      return;
    }
    const [start, end] = whole ? [0, this.after.length] : this.span(from, to);
    const next = textOffsets(this.after, steps.unit, start, end);
    if (next.length < 3) delete patch.timing!.textSteps;
    else {
      steps.interval *= (offsets.length - 1) / (next.length - 1);
      steps.interval = Math.min(steps.interval, 1 / (next.length - 2));
      steps.offsets = next;
    }
  }
}
