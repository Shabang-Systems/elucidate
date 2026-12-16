import { useMemo } from "react";
import type { Morph } from "../../api/animation";
import { mix } from "../../api/morph/contour";
import { matchFragments, type Run } from "../../api/morph/fragments";
import { paint } from "../../api/morph/vector";
import { defaultType } from "../../api/style";
import type { Item } from "../scene";
import { displayText } from "../../api/references";
import { useAppSelector } from "../../api/store";
import { ListMarkers } from "../list-markers";
import { textLayout, textStyle } from "../text-metrics";
import { OutlineMorph } from "./outline-morph";
import { textRuns } from "./text-runs";

type Props = { from: Item; to: Item; morph: Morph; progress: number };

function GlyphRun({ run, item, opacity }: { run: Run; item: Item; opacity: number }) {
  const style = paint(item);
  return <text x={run.x} y={run.y + run.height / 2} dominantBaseline="central" fill={style.fill}
    stroke={style.stroke} strokeWidth={style.strokeWidth} opacity={opacity * run.opacity}
    style={textLayout(style.typography ?? defaultType)}>{run.text}</text>;
}

function Decorations({ layout, opacity }: { layout: ReturnType<typeof textRuns>; opacity: number }) {
  const { item, type, text, top, height } = layout;
  const style = paint(item);
  if (!style.background && (!type.bullet || type.bullet === "none")) return null;
  return <g opacity={opacity}>
    {style.background && <rect x={item.x} y={item.y} width={item.width} height={item.height} fill={style.background} />}
    {type.bullet && type.bullet !== "none" && <foreignObject x={item.x} y={top} width={item.width} height={height} className={textStyle}>
      <ListMarkers text={text} paragraphs={item.paragraphs} bullet={type.bullet}
        style={{ ...textLayout(type), color: style.fill, WebkitTextStroke: `${style.strokeWidth}px ${style.stroke}` }} />
    </foreignObject>}
  </g>;
}

export function TextMorph({ from, to, morph, progress: t }: Props) {
  const leftText = useAppSelector(state => from.content?.kind === "text" ? displayText(from.content.text, state.slides) : "");
  const rightText = useAppSelector(state => to.content?.kind === "text" ? displayText(to.content.text, state.slides) : "");
  const key = JSON.stringify([from, to, leftText, rightText, morph]);
  const { before, after, pairs } = useMemo(() => {
    const before = textRuns(from, leftText, morph.unit), after = textRuns(to, rightText, morph.unit);
    const pairs = matchFragments(before.fragments.map(f => f.text), after.fragments.map(f => f.text), morph);
    return { before, after, pairs };
  }, [key]);
  const a = before.fragments, b = after.fragments;
  const decoration = <><Decorations layout={before} opacity={1 - t} /><Decorations layout={after} opacity={t} /></>;
  const sameStyle = JSON.stringify(from.style) === JSON.stringify(to.style);
  if (morph.mode === "typewriter") {
    const count = Math.round((a.length + b.length) * t);
    const deleting = count < a.length;
    const units = deleting ? a.slice(0, a.length - count) : b.slice(0, count - a.length);
    return <>{decoration}{units.flatMap(f => f.runs).map((run, i) =>
      <GlyphRun key={i} run={run} item={deleting ? from : to} opacity={1} />)}</>;
  }
  const shared = pairs.some(([i, j]) => i >= 0 && j >= 0);
  return <>{decoration}{pairs.flatMap(([i, j], index) => {
    const left = a[i]?.runs ?? [], right = b[j]?.runs ?? [];
    return Array.from({ length: Math.max(left.length, right.length) }, (_, k) => {
      const x = left[k], y = right[k], id = `${index}-${k}`;
      if (!x) return <GlyphRun key={id} run={y} item={to} opacity={shared ? Math.max(0, 2 * t - 1) : t} />;
      if (!y) return <GlyphRun key={id} run={x} item={from} opacity={shared ? Math.max(0, 1 - 2 * t) : 1 - t} />;
      if (morph.mode === "morph") return <OutlineMorph key={id} from={from} to={to} morph={morph}
        left={x} right={y} progress={t} />;
      const box = { x: mix(x.x, y.x, t), y: mix(x.y, y.y, t) };
      if (x.text === y.text && sameStyle) {
        return <GlyphRun key={id} run={{ ...x, ...box, opacity: mix(x.opacity, y.opacity, t) }} item={from} opacity={1} />;
      }
      return <g key={id}>
        <GlyphRun run={{ ...x, ...box }} item={from} opacity={1 - t} />
        <GlyphRun run={{ ...y, ...box }} item={to} opacity={t} />
      </g>;
    });
  })}</>;
}
