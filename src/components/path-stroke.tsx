import { useId, useMemo, type SVGProps } from "react";
import type { Cap, CapSize, ObjectStyle } from "../api/style";

type Props = SVGProps<SVGPathElement> & {
  paint: Pick<ObjectStyle, "startCap" | "endCap" | "startCapSize" | "endCapSize" | "stroke" | "strokeWidth">;
  closed?: boolean;
};

const ends = {
  flat: null,
  round: <circle r={0.5} />,
  square: <rect x={-0.5} y={-0.5} width={1} height={1} />,
  arrow: <path d="M-4 -2.5 0 0 -4 2.5" fill="none" stroke="currentColor" strokeWidth={1} strokeLinecap="round" />,
  triangle: <path d="M-5 -2.75 0.75 0 -5 2.75Z" />,
  stealth: <path d="M-4 0 -5 -2.75 0 0 -5 2.75Z" />,
  dot: <circle r={2.25} />,
  diamond: <path d="M-4 0 -1 -2.5 2 0 -1 2.5Z" />,
} satisfies Record<Cap, React.ReactNode>;

// DrawingML specifies dimensions in stroke widths. The shaft stops inside
// the marker while its tip stays at the actual endpoint of the editable path.
function marker(cap: Cap, size?: CapSize) {
  if (!size) return { shape: ends[cap], inset: 0 };
  const scale = { sm: 2, med: 3, lg: 5 };
  const x = scale[size.length], y = scale[size.width] / 2;
  switch (cap) {
    case "triangle":
      return { shape: <path d={`M${-x} ${-y} 0 0 ${-x} ${y}Z`} />, inset: x - .5 };
    case "stealth": {
      const notch = size.length === "lg" ? 3 : x - 1;
      return { shape: <path d={`M${-notch} 0 ${-x} ${-y} 0 0 ${-x} ${y}Z`} />, inset: notch };
    }
    case "diamond":
      return { shape: <path d={`M0 ${-y} ${x/2} 0 0 ${y} ${-x/2} 0Z`} />, inset: 0 };
    case "dot":
      return { shape: <ellipse rx={x/2} ry={y} />, inset: 0 };
    case "arrow": {
      const run = Math.min(x, 4.5), rise = Math.min(y + .25, 2.5);
      const inset = Math.hypot(run, rise) / (2 * rise);
      const back = -run - inset;
      return { shape: <path d={`M${back} ${-rise} ${-inset} 0 ${back} ${rise}`} fill="none"
        stroke="currentColor" strokeWidth={1} strokeLinecap="round" strokeLinejoin="miter" />, inset };
    }
    default:
      return { shape: ends[cap], inset: 0 };
  }
}

// SVG resolves endpoint tangents for lines and curves, including when reversed.
export function PathStroke({ paint, closed, ...props }: Props) {
  const id = useId().replace(/:/g, "");
  const { startCap = "round", endCap = "round", stroke, strokeWidth } = paint;
  const simple = closed || (startCap === "round" && endCap === "round");
  const start = marker(startCap, paint.startCapSize), end = marker(endCap, paint.endCapSize);
  const markers = simple ? [] : [start, end];
  const dash = useMemo(() => {
    if (!props.d || simple || !strokeWidth || !(start.inset || end.inset)) return;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", props.d);
    const length = path.getTotalLength();
    const gap = start.inset * strokeWidth;
    return `0 ${gap} ${Math.max(0, length - gap - end.inset * strokeWidth)} ${length + 1}`;
  }, [props.d, simple, strokeWidth, start.inset, end.inset]);
  return <>
    {!simple && <defs>{markers.map(({ shape }, i) => shape &&
      <marker key={i} id={`${id}-${i}`} markerUnits="strokeWidth" orient="auto-start-reverse"
        viewBox="-8 -4 12 8" markerWidth={12} markerHeight={8} refX={0} refY={0}
        color={stroke} fill={stroke} stroke="none" strokeLinejoin="round" pointerEvents="none">
        {shape}
      </marker>)}</defs>}
    <path strokeDasharray={dash} {...props} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap={simple ? "round" : "butt"}
      markerStart={simple || startCap === "flat" ? undefined : `url(#${id}-0)`}
      markerEnd={simple || endCap === "flat" ? undefined : `url(#${id}-1)`} />
  </>;
}
