import type { ReactNode } from "react";
import type { Morph } from "../../api/animation";
import { mix } from "../../api/morph/contour";
import type { Item } from "../scene";
import { OutlineMorph } from "./outline-morph";
import { TextMorph } from "./text-morph";

type Props = { from: Item; to: Item; morph: Morph; progress: number; source: ReactNode; target: ReactNode };

export function ObjectMorph({ from, to, progress, morph, source, target }: Props) {
  const t = Math.max(0, Math.min(1, progress));
  const a = from.content?.kind === "text", b = to.content?.kind === "text";
  const angle = mix(from.rotation ?? 0, to.rotation ?? 0, t);
  const x = mix(from.x + from.width / 2, to.x + to.width / 2, t);
  const y = mix(from.y + from.height / 2, to.y + to.height / 2, t);
  const crossfade = morph.mode === "crossfade" || a !== b;
  const props = { from, to, morph, progress: t };
  return <g pointerEvents="none" opacity={mix(from.opacity ?? 1, to.opacity ?? 1, t)} transform={`rotate(${angle} ${x} ${y})`}>
    {t === 0 ? source : t === 1 ? target : crossfade ? <>
      <g opacity={1 - t}>{source}</g>
      <g opacity={t}>{target}</g>
    </> : a ? <TextMorph {...props} /> : <OutlineMorph {...props} />}
  </g>;
}
