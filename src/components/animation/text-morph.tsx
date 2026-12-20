import { useMemo } from "react";
import type { Morph } from "../../api/animation";
import { mix } from "../../api/morph/contour";
import { leftAligned, matchFragments, movingRun, type Run } from "../../api/morph/fragments";
import { paint, samePaint } from "../../api/morph/vector";
import { markerType } from "../../api/list";
import { runPaint } from "../../api/text-runs";
import type { Item } from "../scene";
import { displayText } from "../../api/references";
import { useAppSelector } from "../../api/store";
import { runDecoration, textLayout, textPaint } from "../text-metrics";
import { OutlineMorph } from "./outline-morph";
import { Crossfade } from "./crossfade";
import { textRuns } from "./text-runs";

type Props = { leftText: string; rightText: string; from: Item; to: Item; morph: Morph; progress: number };

function GlyphRun({ run, item, opacity }: { run: Run; item: Item; opacity: number }) {
  const style = paint(item);
  // Match the settled HTML text's line box and pixel rounding at fractional zoom.
  const ink = runPaint(style, run.offset, !!run.marker);
  const type = run.marker ? markerType(ink.type) : ink.type;
  return <foreignObject x={run.marker === "end" ? run.x - run.width : run.x} y={run.y}
    width={run.width} height={run.height} overflow="visible">
    <div className="whitespace-pre" style={{ ...textLayout(type), ...textPaint(ink, opacity * run.opacity),
      paddingLeft: 0, textAlign: run.marker === "end" ? "right" : "left", textDecorationLine: "none" }}>
      {!run.marker && (type.strikethrough || type.underline) ? <span style={runDecoration(type)}>{run.text}</span> : run.text}
    </div>
  </foreignObject>;
}

function Background({ item, opacity }: { item: Item; opacity: number }) {
  const { background } = paint(item);
  return background && <rect x={item.x} y={item.y} width={item.width} height={item.height} fill={background} opacity={opacity} />;
}

export function TypedText({ item, progress, unit = "character" }: { item: Item; progress: number; unit?: Morph["unit"] }) {
  const text = useAppSelector(state => item.content?.kind === "text" ? displayText(item.content.text, state.slides) : "");
  const key = JSON.stringify([item, text, unit]);
  const fragments = useMemo(() => textRuns(item, text, unit), [key]);
  const count = Math.round(fragments.length * progress);
  return <><Background item={item} opacity={progress} />
    {fragments.slice(0, count).flatMap(f => [...f.markers, ...f.runs]).map((run, i) =>
      <GlyphRun key={i} run={run} item={item} opacity={1} />)}
  </>;
}

export function TextMorph({ from, to, leftText, rightText, morph, progress: t }: Props) {
  const key = JSON.stringify([from, to, leftText, rightText, morph]);
  const { before, after, pairs, sameStyle } = useMemo(() => {
    const before = textRuns(from, leftText, morph.unit), after = textRuns(to, rightText, morph.unit);
    for (const fragment of [...before, ...after]) fragment.markers = fragment.markers.map(leftAligned);
    const pairs = matchFragments(before.map(f => f.text), after.map(f => f.text), morph);
    return { before, after, pairs, sameStyle: samePaint(from, to, "glyphs") };
  }, [key]);
  const decoration = (from.style?.background || to.style?.background) &&
    <Crossfade progress={t} from={<Background item={from} opacity={1} />} to={<Background item={to} opacity={1} />} />;
  const shared = pairs.some(([i, j]) => i >= 0 && j >= 0);
  return <>{decoration}{pairs.flatMap(([i, j], index) => (["markers", "runs"] as const).flatMap(kind => {
    const left = before[i]?.[kind] ?? [], right = after[j]?.[kind] ?? [];
    return Array.from({ length: Math.max(left.length, right.length) }, (_, k) => {
      const x = left[k], y = right[k], id = `${index}-${kind}-${k}`;
      // Hold the native font at either endpoint, even when a player
      // keeps the morph mounted between transitions.
      if (t === 0) return x && <GlyphRun key={id} run={x} item={from} opacity={1} />;
      if (t === 1) return y && <GlyphRun key={id} run={y} item={to} opacity={1} />;
      if (morph.mode === "move") {
        if (!x || (y && x.opacity === 0)) return <GlyphRun key={id} run={y} item={to} opacity={t} />;
        if (!y || y.opacity === 0) return <GlyphRun key={id} run={x} item={from} opacity={1 - t} />;
      }
      if (!x) return <GlyphRun key={id} run={movingRun(y, to, from, 1 - t)} item={to} opacity={shared ? Math.max(0, 2 * t - 1) : t} />;
      if (!y) return <GlyphRun key={id} run={movingRun(x, from, to, t)} item={from} opacity={shared ? Math.max(0, 1 - 2 * t) : 1 - t} />;
      const box = { x: mix(x.x, y.x, t), y: mix(x.y, y.y, t) };
      if (x.text === y.text && sameStyle && (x.offset === y.offset || !from.style?.typography?.runs?.length)) {
        return <GlyphRun key={id} run={{ ...x, ...box, opacity: mix(x.opacity, y.opacity, t) }} item={from} opacity={1} />;
      }
      if (!x.marker && morph.mode === "morph") return <OutlineMorph key={id} from={from} to={to} morph={morph}
        left={x} right={y} progress={t} />;
      return <Crossfade key={id} progress={t}
        from={<GlyphRun run={{ ...x, ...box }} item={from} opacity={1} />}
        to={<GlyphRun run={{ ...y, ...box }} item={to} opacity={1} />} />;
    });
  }))}</>;
}
