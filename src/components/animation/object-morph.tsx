import { mixCrop } from "../../api/morph/image";
import { samePaint } from "../../api/morph/vector";
import { artworkStamp } from "../../api/media/math-artwork";
import { defaultText } from "../../api/style";
import { interpolateLine } from "../../api/cels/line";
import { mergeFields } from "../../api/cels/values";
import { SceneObject } from "../scene-object";
import { HtmlMorph } from "./html-morph";
import { MathMorph } from "./math-morph";
import type { ReactNode } from "react";
import type { Morph } from "../../api/animation";
import { mix, mixAngle } from "../../api/morph/contour";
import { displayText } from "../../api/references";
import { useAppSelector } from "../../api/store";
import type { Item } from "../scene";
import { Appearance } from "./appearance";
import { OutlineMorph } from "./outline-morph";
import { TextMorph } from "./text-morph";

type Props = { from: Item; to: Item; morph: Morph; progress: number; source: ReactNode; target: ReactNode };

export function ObjectMorph({ from, to, morph, progress, source, target }: Props) {
  const t = Math.max(0, Math.min(1, progress));
  const a = from.content?.kind === "text", b = to.content?.kind === "text";
  const left = useAppSelector(state => from.content?.kind === "text" ? displayText(from.content.text, state.slides) : "");
  const right = useAppSelector(state => to.content?.kind === "text" ? displayText(to.content.text, state.slides) : "");
  const { mode } = morph;
  if (mode !== "crossfade" && mode !== "move" && mode !== "morph") {
    const leaving = t < 0.5;
    return <Appearance item={leaving ? from : to} effect={mode}
      progress={mode === "instant" ? 1 : Math.abs(2 * t - 1)} unit={a && b ? morph.unit : "character"}>
      {leaving ? source : target}
    </Appearance>;
  }

  const start = { x: from.x + from.width/2, y: from.y + from.height/2 };
  const end = { x: to.x + to.width/2, y: to.y + to.height/2 };
  const x = mix(start.x, end.x, t), y = mix(start.y, end.y, t);
  const angle = mixAngle(from.rotation ?? 0, to.rotation ?? 0, t);
  // Imported Move links carry the original equation ink with the box.
  // Explicit Morph still interpolates the editable glyph contours.
  const moveArtwork = mode === "move" && from.content?.kind === "math" && to.content?.kind === "math"
    && from.content.artwork?.stamp === artworkStamp(from.content.source, from.style?.fill ?? defaultText.fill)
    && to.content.artwork?.stamp === artworkStamp(to.content.source, to.style?.fill ?? defaultText.fill);
  let body: ReactNode;
  // Keep both HTML documents mounted across the first and last ticks.
  if (mode !== "crossfade" && from.content?.kind === "html" && to.content?.kind === "html") {
    body = <HtmlMorph from={{...from,source:from.content.source}} to={{...to,source:to.content.source}} progress={t} />;
  } else if (t === 0 || t === 1) body = t === 0 ? source : target;
  else if (!moveArtwork && mode !== "crossfade" && from.content?.kind === "math" && to.content?.kind === "math") {
    body = <MathMorph from={from} to={to} progress={t} />;
  } else if (mode === "move" && from.content?.kind === "image" && to.content?.kind === "image" &&
      from.content.src === to.content.src && !!from.content.transpose === !!to.content.transpose &&
      !!from.content.mirror?.[0] === !!to.content.mirror?.[0] && !!from.content.mirror?.[1] === !!to.content.mirror?.[1] &&
      (from.content.crop || to.content.crop) && samePaint(from, to)) {
    const width = mix(from.width, to.width, t), height = mix(from.height, to.height, t);
    const crop = mixCrop(from, to, t, from.content.crop, to.content.crop, from.content.transpose);
    body = <SceneObject ghost item={{ ...from, x:x-width/2, y:y-height/2, width, height,
      content: { ...from.content, crop } }} />;
  } else if (mode === "move" && from.content?.kind === "path" && from.content.tool === "line" &&
      to.content?.kind === "path" && to.content.tool === "line") {
    // Stretching the bounding box also stretches the stroke and arrowheads.
    const line = interpolateLine({ ...from, content: from.content }, { ...to, content: to.content }, t);
    const paint = mergeFields({style: from.style}, {style: to.style}, t);
    body = <SceneObject item={{...from, ...line, style: paint.style as Item["style"]}} ghost />;
  } else if (mode === "move" && from.content?.kind === to.content?.kind &&
      JSON.stringify(from.content) === JSON.stringify(to.content) && samePaint(from, to) &&
      (!a || (from.paragraphs ?? []).every((value,i) => value === (to.paragraphs?.[i] ?? 1)) &&
        (to.paragraphs ?? []).every((value,i) => value === (from.paragraphs?.[i] ?? 1)))) {
    const sx = mix(from.width, to.width, t) / from.width;
    const sy = mix(from.height, to.height, t) / from.height;
    body = <g transform={`translate(${x} ${y}) scale(${sx} ${sy}) translate(${-start.x} ${-start.y})`}>{source}</g>;
  } else if (mode === "crossfade" || (mode === "move" && !(a && b))) {
    const move = mode === "move";
    const place = (item: Item, center: {x:number;y:number}) => move ?
      `translate(${x} ${y}) scale(${mix(from.width,to.width,t)/item.width} ${mix(from.height,to.height,t)/item.height}) translate(${-center.x} ${-center.y})` : undefined;
    body = <g style={moveArtwork ? {isolation:"isolate"} : undefined}>
      <g opacity={1 - t} transform={place(from, start)}>{source}</g>
      <g opacity={t} transform={place(to, end)} style={moveArtwork ? {mixBlendMode:"plus-lighter"} : undefined}>{target}</g>
    </g>;
  } else if (a && b) body = <TextMorph leftText={left} rightText={right} from={from} to={to} morph={morph} progress={t} />;
  else body = <OutlineMorph morph={morph} progress={t}
    from={a ? { ...from, content: { kind: "text", text: left } } : from}
    to={b ? { ...to, content: { kind: "text", text: right } } : to} />;
  return <g pointerEvents="none" opacity={mix(from.opacity ?? 1, to.opacity ?? 1, t)} transform={`rotate(${angle} ${x} ${y})`}>
    {body}
  </g>;
}
