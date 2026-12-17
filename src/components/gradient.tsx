import type { Gradient } from "../api/style";

export function GradientPaint({ id, start, gradient }: { id: string; start: string; gradient: Gradient }) {
  const stops = <><stop stopColor={start}/><stop offset="1" stopColor={gradient.color}/></>;
  return <defs>{gradient.kind === "radial"
    ? <radialGradient id={id}>{stops}</radialGradient>
    : <linearGradient id={id} x2={gradient.kind === "vertical" ? 0 : 1} y2={gradient.kind === "horizontal" ? 0 : 1}>{stops}</linearGradient>}
  </defs>;
}
