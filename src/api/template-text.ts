import { segments } from "./morph/fragments";
import type { ObjectStyle } from "./style";
import { runPaint } from "./text-runs";

export function fitTemplateText(style: ObjectStyle, source: string, target: string): ObjectStyle {
  const base = style.typography;
  if (!base?.runs?.length || source === target) return style;
  const [first] = base.runs;
  const whole = base.runs.length === 1 && first.start === 0 && first.end === source.length;
  if (!target) {
    // A new box needs a typing style before there is a range to format.
    const { type, ...paint } = runPaint(style, whole ? 0 : undefined);
    const { runs, ...typography } = type;
    return { ...style, ...paint, typography };
  }
  if (whole) return { ...style, typography: { ...base, runs: [{ ...first, end: target.length }] } };

  // Runs are sorted and disjoint, so both endpoints advance the same cursor.
  const from = segments(source, "grapheme");
  const to = segments(target, "grapheme");
  let index = 0;
  const offset = (pos: number) => {
    while (index < from.length && from[index].index < pos) index++;
    return to[index]?.index ?? target.length;
  };
  const { runs, ...typography } = base;
  const fitted = runs.map(r => ({ ...r, start: offset(r.start), end: offset(r.end) }))
    .filter(r => r.start < r.end);
  return { ...style, typography: fitted.length ? { ...typography, runs: fitted } : typography };
}
