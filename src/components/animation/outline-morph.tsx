import { defaultJoin } from "../../api/style";
import { mathGlyphs } from "../../api/media/math";
import { glyphOutlines } from "../../api/media/math-contours";
import { useMemo } from "react";
import type { Morph } from "../../api/animation";
import { matchContours, contourPath, mix } from "../../api/morph/contour";
import { paint, vectorContours, type Outline } from "../../api/morph/vector";
import { glyphContours } from "../../api/morph/glyph";
import type { Run } from "../../api/morph/fragments";
import { textRuns } from "./text-runs";
import { runPaint } from "../../api/text-runs";
import type { Item } from "../scene";

type Props = { from: Item; to: Item; progress: number; morph: Morph; left?: Run; right?: Run };

function contours(item: Item, run?: Run) {
  if (item.content?.kind === "math") return mathGlyphs(item.content.source, item, paint(item).fill).flatMap(glyphOutlines);
  if (item.content?.kind !== "text") return vectorContours(item);
  const style = paint(item);
  const runs = run ? [run] : textRuns(item, item.content.text, "textbox").flatMap(f => [...f.markers, ...f.runs]);
  const shapes = runs.filter(r => r.opacity > 0).flatMap(r => glyphContours(r, runPaint(style, r.offset, !!r.marker).type));
  return shapes.sort((a, b) => b.points.length - a.points.length);
}

function collapsed(outline: Outline): Outline {
  const n = outline.points.length;
  const center = outline.points.reduce((c, p) => ({ x: c.x + p.x / n, y: c.y + p.y / n }), { x: 0, y: 0 });
  return { points: [center], knots: [], closed: true };
}

export function OutlineMorph({ from, to, progress: t, morph, left, right }: Props) {
  // Endpoints returned over IPC can have fresh identities on every frame.
  const key = JSON.stringify([left ?? from, right ?? to, from.style, to.style, morph.anchors]);
  const plan = useMemo(() => {
    const a = contours(from, left), b = contours(to, right);
    return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => {
      const x = a[i] ?? collapsed(a[0] ?? b[i]), y = b[i] ?? collapsed(b[0] ?? a[i]);
      const pins = (morph.anchors ?? []).map(([u, v]): [number, number] => [x.knots[u], y.knots[v]]);
      return { spans: matchContours(x, y, pins), closed: x.closed && y.closed };
    });
  }, [key]);
  const a = runPaint(paint(from), left?.offset, !!left?.marker);
  const b = runPaint(paint(to), right?.offset, !!right?.marker);
  const blend = (x: string, y: string) => x === y ? x : `color-mix(in oklab, ${x}, ${y} ${100 * t}%)`;
  const d = plan.map(({ spans, closed }) => contourPath(spans, t, closed)).join("");
  const current = t < .5 ? from : to;
  return <path d={d} fillRule="evenodd" strokeLinecap="round"
    strokeLinejoin={paint(current).strokeJoin ?? defaultJoin(current.content?.kind)}
    strokeMiterlimit={mix(paint(from).miterLimit ?? 10, paint(to).miterLimit ?? 10, t)}
    fill={blend(from.content?.kind === "path" && !from.content.closed ? "transparent" : a.fill,
      to.content?.kind === "path" && !to.content.closed ? "transparent" : b.fill)}
    strokeWidth={mix(a.strokeWidth, b.strokeWidth, t)} stroke={blend(a.stroke, b.stroke)}
    opacity={mix(left?.opacity ?? 1, right?.opacity ?? 1, t)} />;
}
