import { useId, type ReactNode } from "react";
import type { Morph } from "../../api/animation";
import { TypedText } from "./text-morph";
import { paint, vectorPath } from "../../api/morph/vector";
import type { Item } from "../scene";

type Props = { unit?: Morph["unit"]; item: Item; progress: number; effect?: string; children: ReactNode };

export function Appearance({ item, progress, effect, children, unit }: Props) {
  const mask = useId().replace(/:/g, "");
  const t = Math.max(0, Math.min(1, progress));
  if (!t) return null;
  const { x, y, width, height, rotation = 0, opacity = 1 } = item;
  const cx = x + width / 2, cy = y + height / 2;
  let transform = `rotate(${rotation} ${cx} ${cy})`;
  let alpha = opacity;
  if (t === 1) return <g opacity={opacity} transform={transform}>{children}</g>;
  if (effect === "typewriter" && item.content?.kind === "text") {
    children = <TypedText item={item} progress={t} unit={unit} />;
  } else if (effect === "draw" && item.content?.kind !== "text") {
    const path = vectorPath(item);
    const style = paint(item);
    // A temporary outline lets fill-only objects draw before filling in.
    const fill = path.closed ? Math.max(0, 4 * t - 3) : 0;
    const temporary = !style.strokeWidth || style.stroke.endsWith("00") && style.stroke.length === 9;
    children = <path transform={`translate(${path.x} ${path.y})`} d={path.d} pathLength={1} strokeDasharray={`${t} 1`}
      stroke={temporary ? style.fill : style.stroke} strokeWidth={temporary ? 2 * (1 - fill) : style.strokeWidth}
      strokeLinejoin="round" fill={style.fill} fillRule="evenodd" fillOpacity={fill} pointerEvents="none" />;
  } else if (effect === "wipe" || effect === "draw" || effect === "typewriter") {
    const fraction = effect === "typewriter" ? Math.floor(t * 16) / 16 : t;
    children = <>
      <defs><clipPath id={mask}><rect x={x} y={y} width={width * fraction} height={height} /></clipPath></defs>
      <g clipPath={`url(#${mask})`}>{children}</g>
    </>;
  } else if (effect === "scale") {
    transform += ` translate(${cx} ${cy}) scale(${t}) translate(${-cx} ${-cy})`;
  } else if (effect === "instant") alpha *= Number(t >= 0.5);
  else alpha *= t;
  return <g opacity={alpha} transform={transform}>{children}</g>;
}
