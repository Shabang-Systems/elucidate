import { useMemo } from "react";
import { mathGlyphs } from "../../api/media/math";
import { glyphOutlines } from "../../api/media/math-contours";
import { contourPath, matchContours, mix } from "../../api/morph/contour";
import type { Outline } from "../../api/morph/vector";
import { defaultText } from "../../api/style";
import { MathGlyph } from "../media/math";
import type { Item } from "../scene";

function glyphs(item: Item) {
  if (item.content?.kind !== "math") return [];
  return mathGlyphs(item.content.source, item, item.style?.fill ?? defaultText.fill);
}

// New and disappearing counters travel with the opposite glyph's center.
function collapse(loop: Outline) {
  const n = loop.points.length;
  const center = loop.points.reduce((c, p) => ({ x: c.x + p.x / n, y: c.y + p.y / n }), { x: 0, y: 0 });
  return { closed: true, points: [center] };
}

export function MathMorph({ from, to, progress: t }: { from: Item; to: Item; progress: number }) {
  const plan = useMemo(() => {
    const a = glyphs(from),
      b = glyphs(to);
    const unused = new Set(b.keys());
    // Reserve identical symbols before pairing substitutions in reading order.
    // Otherwise an inserted symbol can steal the next shared glyph.
    const targets = a.map((g) => {
      const index = b.findIndex((h, i) => unused.has(i) && h.symbol === g.symbol && h.path === g.path);
      unused.delete(index);
      return index;
    });
    const remaining = [...unused];
    const pairs = a.map((_, i) => (targets[i] >= 0 ? targets[i] : (remaining.shift() ?? -1)));
    return [...pairs, ...remaining].map((target, i) => {
      const left = a[i],
        right = b[target];
      if (!left?.path || !right?.path || left.path === right.path) return { left, right };
      const start = glyphOutlines(left),
        end = glyphOutlines(right);
      const spans = Array.from({ length: Math.max(start.length, end.length) }, (_, j) =>
        matchContours(start[j] ?? collapse(start[0]), end[j] ?? collapse(end[0])),
      );
      return { left, right, spans };
    });
  }, [JSON.stringify([from, to])]);
  const dx = to.x + to.width / 2 - from.x - from.width / 2;
  const dy = to.y + to.height / 2 - from.y - from.height / 2;
  return (
    <g>
      {plan.map(({ left, right, spans }, i) => {
        if (!left || !right || left.text !== right.text)
          return (
            <g key={i}>
              {left && (
                <g opacity={1 - t} transform={`translate(${dx * t} ${dy * t})`}>
                  <MathGlyph {...left} />
                </g>
              )}
              {right && (
                <g opacity={t} transform={`translate(${dx * (t - 1)} ${dy * (t - 1)})`}>
                  <MathGlyph {...right} />
                </g>
              )}
            </g>
          );
        const color =
          left.color === right.color
            ? left.color
            : `color-mix(in oklab, ${left.color}, ${right.color} ${100 * t}%)`;
        if (spans)
          return (
            <path
              key={i}
              fill={color}
              fillRule="evenodd"
              d={spans.map((span) => contourPath(span, t, true)).join("")}
            />
          );
        const fields = ["a", "b", "c", "d", "e", "f"] as const;
        const matrix = new DOMMatrix(fields.map((k) => mix(left.matrix[k], right.matrix[k], t)));
        const a = left.clip, b = right.clip;
        const clip = a && b ? {
          x: mix(a.x, b.x, t), y: mix(a.y, b.y, t),
          width: mix(a.width, b.width, t), height: mix(a.height, b.height, t),
        } : a;
        return <MathGlyph {...left} key={i} matrix={matrix} color={color} clip={clip} />;
      })}
    </g>
  );
}
