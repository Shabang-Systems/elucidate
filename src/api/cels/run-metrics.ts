import { textTracking, textWeight, type ObjectStyle, type TextRun } from "../style";

const metrics = ["size", "strokeWidth", "letterSpacing", "fontWeight", "fontWidth"] as const;

// A gap inherits from its own box. Walk each side once, including when
// one word gains a new override or loses the last one on the next pose.
function intervals(runs: TextRun[]) {
  let i = 0;
  return (start: number) => {
    while (runs[i]?.end <= start) i++;
    const run = runs[i];
    return run?.start <= start ? { run, end: run.end } : { end: run?.start ?? Infinity };
  };
}

function defaults(style: ObjectStyle) {
  const type = style.typography!;
  return { fontWeight: textWeight(type), fontWidth: type.fontWidth ?? 100, size: type.size, strokeWidth: style.strokeWidth, letterSpacing: textTracking(type) };
}

export function interpolateRunMetrics(before: ObjectStyle, after: ObjectStyle, p: number) {
  const from = before.typography?.runs ?? [], to = after.typography?.runs ?? [];
  if (!before.typography || !after.typography || from === to ||
      !metrics.some(key => from.some(r => r[key] !== undefined) || to.some(r => r[key] !== undefined))) return;
  const left = intervals(from), right = intervals(to);
  const a = defaults(before), b = defaults(after);
  const result: TextRun[] = [];
  for (let start = 0; ; ) {
    const old = left(start), next = right(start);
    const end = Math.min(old.end, next.end);
    if (!Number.isFinite(end)) return result;
    const part = { ...old.run, start, end };
    for (const key of metrics) {
      if (old.run?.[key] === undefined && next.run?.[key] === undefined) continue;
      const x = old.run?.[key] ?? a[key], y = next.run?.[key] ?? b[key];
      const value = x + (y - x) * p;
      part[key] = key === "size" ? Math.max(1, Math.min(1024, value))
        : key === "fontWeight" ? Math.max(1, Math.min(1000, value))
        : key === "fontWidth" ? Math.max(50, Math.min(200, value))
        : key === "strokeWidth" ? Math.max(0, Math.min(100, value)) : value;
    }
    if (old.run || metrics.some(key => part[key] !== undefined)) result.push(part);
    start = end;
  }
}
