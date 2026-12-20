import { mixCrop } from "../../api/morph/image";
import { samePaint } from "../../api/morph/vector";
import { artworkInk, artworkStamp } from "../../api/media/math-artwork";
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
import type { Box } from "../../api/scene";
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

  const center = (box: Box) => ({ x: box.x + box.width/2, y: box.y + box.height/2 });
  const start = center(from), end = center(to);
  const x = mix(start.x, end.x, t), y = mix(start.y, end.y, t);
  const angle = mixAngle(from.rotation ?? 0, to.rotation ?? 0, t);
  // Imported Move links carry the original equation ink with the box.
  // Explicit Morph still interpolates the editable glyph contours.
  const leftMath = from.content?.kind === "math" ? from.content : undefined;
  const rightMath = to.content?.kind === "math" ? to.content : undefined;
  const moveArtwork = mode === "move" && leftMath && rightMath
    && leftMath.artwork?.stamp === artworkStamp(leftMath.source, from.style?.fill ?? defaultText.fill)
    && rightMath.artwork?.stamp === artworkStamp(rightMath.source, to.style?.fill ?? defaultText.fill);
  let transform = `rotate(${angle} ${x} ${y})`;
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
      (from.content.shear || to.content.shear || from.content.crop || to.content.crop || from.content.tile?.enabled || to.content.tile?.enabled) && samePaint(from, to)
      && !!from.content.tile?.enabled === !!to.content.tile?.enabled) {
    const width = mix(from.width, to.width, t), height = mix(from.height, to.height, t);
    const crop = mixCrop(from.content.tile?.enabled ? from.content.tile : from,
      to.content.tile?.enabled ? to.content.tile : to, t, from.content.crop, to.content.crop,
      !from.content.tile?.enabled && from.content.transpose);
    body = <SceneObject ghost item={{ ...from, x:x-width/2, y:y-height/2, width, height,
      content: { ...from.content, shear: mix(from.content.shear ?? 0, to.content.shear ?? 0, Math.max(0, Math.min(1, t))),
        ...mergeFields({tile:from.content.tile}, {tile:to.content.tile}, t), crop } }} />;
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
    // Keep the same artwork mounted at both ends of the move.
    transform += ` translate(${x} ${y}) scale(${sx} ${sy}) translate(${-start.x} ${-start.y})`;
    body = source;
  } else if (mode === "crossfade" || (mode === "move" && !(a && b))) {
    // Resizing one equation can change its preview margins independently
    // of the editable box. Bring both copies of its ink to the same bounds.
    const alignInk = moveArtwork && leftMath.source === rightMath.source;
    const first = alignInk && leftMath.artwork ? artworkInk(from, leftMath.artwork) : from;
    const last = alignInk && rightMath.artwork ? artworkInk(to, rightMath.artwork) : to;
    const p = alignInk ? center(first) : start, q = alignInk ? center(last) : end;
    const dx = mix(p.x, q.x, t), dy = mix(p.y, q.y, t);
    const w = mix(first.width, last.width, t), h = mix(first.height, last.height, t);
    const place = (box: Box, origin: typeof start) => mode === "move" ?
      `translate(${dx} ${dy}) scale(${w/box.width} ${h/box.height}) translate(${-origin.x} ${-origin.y})` : undefined;
    // Blend the two weighted layers together before compositing onto the slide.
    // Source-over would let 25% of the backdrop through opaque ink at halfway.
    body = <g style={{ isolation: "isolate" }}>
      <g opacity={1 - t} transform={place(first, p)}>{source}</g>
      <g opacity={t} transform={place(last, q)} style={{ mixBlendMode: "plus-lighter" }}>{target}</g>
    </g>;
  } else if (a && b) body = <TextMorph leftText={left} rightText={right} from={from} to={to} morph={morph} progress={t} />;
  else body = <OutlineMorph morph={morph} progress={t}
    from={a ? { ...from, content: { kind: "text", text: left } } : from}
    to={b ? { ...to, content: { kind: "text", text: right } } : to} />;
  return <g pointerEvents="none" opacity={mix(from.opacity ?? 1, to.opacity ?? 1, t)} transform={transform}>
    {body}
  </g>;
}
