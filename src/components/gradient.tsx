import { gradientAxis, gradientStops } from "../api/gradient";
import type { Gradient } from "../api/style";
import type { Box } from "../api/scene";

type Props = { id: string; start: string; gradient: Gradient; box: Pick<Box, "width" | "height"> };

export function GradientPaint({ id, start, gradient, box }: Props) {
  const stops = gradientStops(start, gradient).map(({ offset, color }, i) =>
    <stop key={i} offset={offset} stopColor={color} />);
  const [cx, cy, rx, ry] = gradient.ellipse ?? [.5, .5, .5, .5];
  return <defs>{gradient.kind === "radial"
    ? <radialGradient id={id} cx={0} cy={0} r={1} fx={gradient.focus?.[0]} fy={gradient.focus?.[1]}
        gradientTransform={`translate(${cx} ${cy}) scale(${rx} ${ry})`}>{stops}</radialGradient>
    : <linearGradient id={id} {...gradientAxis(gradient, box.width, box.height)}>{stops}</linearGradient>}
  </defs>;
}
