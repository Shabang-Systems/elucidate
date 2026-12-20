import type { ReactNode } from "react";

type Props = {
  from: ReactNode;
  to: ReactNode;
  progress: number;
  fromTransform?: string;
  toTransform?: string;
};

// Blend the two weighted layers before compositing onto the slide.
// Source-over would let 25% of the backdrop through opaque ink at halfway.
export function Crossfade({ from, to, progress, fromTransform, toTransform }: Props) {
  return <g style={{ isolation: "isolate" }}>
    {from && <g opacity={1 - progress} transform={fromTransform}>{from}</g>}
    {to && <g opacity={progress} transform={toTransform} style={{ mixBlendMode: "plus-lighter" }}>{to}</g>}
  </g>;
}
