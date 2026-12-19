import { defaultJoin } from "../../api/style";
import { objectEffects, objectPose } from "../../api/cels/object-effects";
import { zoomEffects, zoomPose } from "../../api/cels/zoom";
import { flightEdges, flightOffset, revealMask } from "../../api/cels/flight";
import type { Box } from "../../api/scene";
import { PatternMask } from "./pattern-mask";
import { RevealMask } from "./reveal-mask";
import { useId, type ReactNode } from "react";
import type { Morph } from "../../api/animation";
import { TypedText } from "./text-morph";
import { paint, vectorPath } from "../../api/morph/vector";
import type { Item } from "../scene";

type Props = { unit?: Morph["unit"]; item: Item; progress: number; effect?: string; exiting?: boolean; page?: Box; bounds?: Box; children: ReactNode };

export function Appearance({ item, progress, effect, children, unit, exiting = false, page, bounds = item }: Props) {
  const mask = useId().replace(/:/g, "");
  const t = Math.max(0, Math.min(1, progress));
  if (!t) return null;
  const { x, y, width, height } = bounds;
  const { rotation = 0, opacity = 1 } = item;
  const cx = x + width / 2, cy = y + height / 2;
  let transform = `rotate(${rotation} ${item.x+item.width/2} ${item.y+item.height/2})`;
  let alpha = opacity;
  if (t === 1) return <g opacity={opacity} transform={transform}>{children}</g>;
  const reveal = revealMask(effect);
  const edge = effect && flightEdges[effect];
  if (effect && objectEffects[effect]) {
    const preset = objectEffects[effect];
    const pose = objectPose(preset, bounds, page ?? bounds, t, exiting);
    const move = `translate(${pose.x} ${pose.y}) scale(${pose.sx} ${pose.sy}) translate(${-cx} ${-cy})`;
    if (preset.kind === "peek") {
      children = <>
        <clipPath id={mask}><rect x={x} y={y} width={width} height={height} /></clipPath>
        <g clipPath={`url(#${mask})`}><g transform={move}>{children}</g></g>
      </>;
    } else transform = move+" "+transform;
  } else if (edge && page) {
    const delta = flightOffset(edge, page, bounds);
    transform = `translate(${delta.x*(1-t)} ${delta.y*(1-t)}) ${transform}`;
  } else if (effect === "typewriter" && item.content?.kind === "text") {
    children = <TypedText item={item} progress={t} unit={unit} />;
  } else if (effect === "draw" && item.content && item.content.kind !== "text") {
    const path = vectorPath(item);
    const style = paint(item);
    // A temporary outline lets fill-only objects draw before filling in.
    const fill = path.closed ? Math.max(0, 4 * t - 3) : 0;
    const temporary = !style.strokeWidth || style.stroke.endsWith("00") && style.stroke.length === 9;
    children = <path transform={`translate(${path.x} ${path.y})`} d={path.d} pathLength={1} strokeDasharray={`${t} 1`}
      stroke={temporary ? style.fill : style.stroke} strokeWidth={temporary ? 2 * (1 - fill) : style.strokeWidth}
      strokeLinejoin={style.strokeJoin ?? defaultJoin(item.content?.kind)} strokeMiterlimit={style.miterLimit ?? 10}
      fill={style.fill} fillRule="evenodd" fillOpacity={fill} pointerEvents="none" />;
  } else if (reveal === "blinds") {
    // PowerPoint reveals six equal strips, each from its own top or left edge.
    const vertical = effect === "blindsVertical";
    children = <>
      <defs><clipPath id={mask}>
        {Array.from({ length: 6 }, (_, i) => <rect key={i}
          x={vertical ? x + i * width / 6 : x} y={vertical ? y : y + i * height / 6}
          width={vertical ? t * width / 6 : width} height={vertical ? height : t * height / 6} />)}
      </clipPath></defs>
      <g clipPath={`url(#${mask})`}>{children}</g>
    </>;
  } else if (effect && reveal === "pattern") {
    children = <>
      <defs><PatternMask id={mask} effect={effect} exiting={exiting} progress={t} box={bounds} /></defs>
      <g mask={`url(#${mask})`}>{children}</g>
    </>;
  } else if (effect && reveal === "shape") {
    children = <>
      <defs><RevealMask id={mask} effect={effect} exiting={exiting} progress={t} box={bounds} /></defs>
      <g mask={`url(#${mask})`}>{children}</g>
    </>;
  } else if (reveal === "wipe") {
    // The soft edge travels fully outside the object at either endpoint.
    const vertical = effect === "wipeTop" || effect === "wipeBottom";
    const reverse = effect === "wipeBottom" || effect === "wipeRight";
    // Equivalent repeat clocks can differ by a few ulps. Keep the gradient
    // coordinates stable when the same instant is reached on different passes.
    const feather = .14, edge = (1 + feather) * (Math.round(t * 1e12) / 1e12);
    const start = reverse ? 1 - edge + feather : edge - feather;
    const end = reverse ? 1 - edge : edge;
    children = <>
      <defs>
        <linearGradient id={mask + "edge"} x1={vertical ? 0 : start} x2={vertical ? 0 : end}
          y1={vertical ? start : 0} y2={vertical ? end : 0}>
          <stop offset={0} stopColor="white" />
          <stop offset={1} stopColor="white" stopOpacity={0} />
        </linearGradient>
        <mask id={mask} maskUnits="userSpaceOnUse" x={x} y={y} width={width} height={height}>
          <rect x={x} y={y} width={width} height={height} fill={`url(#${mask}edge)`} />
        </mask>
      </defs>
      <g mask={`url(#${mask})`}>{children}</g>
    </>;
  } else if (effect === "draw" || effect === "typewriter") {
    const fraction = effect === "typewriter" ? Math.floor(t * 16) / 16 : t;
    children = <>
      <defs><clipPath id={mask}><rect x={x} y={y} width={width * fraction} height={height} /></clipPath></defs>
      <g clipPath={`url(#${mask})`}>{children}</g>
    </>;
  } else if (effect && zoomEffects[effect]) {
    const pose = zoomPose(effect, bounds, page, t, exiting);
    transform = `translate(${pose.x} ${pose.y}) scale(${pose.scale}) translate(${-cx} ${-cy}) ${transform}`;
    if (effect === "zoomFade") alpha *= t;
  } else if (effect === "instant") alpha *= Number(t >= 0.5);
  else alpha *= t;
  return <g opacity={alpha} transform={transform}>{children}</g>;
}
