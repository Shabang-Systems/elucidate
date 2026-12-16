import { useId, type SVGProps } from "react";
import type { Cap, ObjectStyle } from "../api/style";

type Props = SVGProps<SVGPathElement> & {
  paint: Pick<ObjectStyle, "startCap" | "endCap" | "stroke" | "strokeWidth">;
  closed?: boolean;
};

const ends = {
  flat: null,
  round: <circle r={0.5} />,
  square: <rect x={-0.5} y={-0.5} width={1} height={1} />,
  arrow: <path d="M-4 -2.5 0 0 -4 2.5" fill="none" stroke="currentColor" strokeWidth={1} strokeLinecap="round" />,
  triangle: <path d="M-5 -2.75 0.75 0 -5 2.75Z" />,
  dot: <circle r={2.25} />,
  diamond: <path d="M-4 0 -1 -2.5 2 0 -1 2.5Z" />,
} satisfies Record<Cap, React.ReactNode>;

// SVG resolves endpoint tangents for lines and curves, including when reversed.
export function PathStroke({ paint, closed, ...props }: Props) {
  const id = useId().replace(/:/g, "");
  const { startCap = "round", endCap = "round", stroke, strokeWidth } = paint;
  const simple = closed || (startCap === "round" && endCap === "round");
  const markers = simple ? [] : [startCap, endCap];
  return <>
    {!simple && <defs>{markers.map((cap, i) => cap !== "flat" &&
      <marker key={i} id={`${id}-${i}`} markerUnits="strokeWidth" orient="auto-start-reverse"
        viewBox="-6 -4 10 8" markerWidth={10} markerHeight={8} refX={0} refY={0}
        color={stroke} fill={stroke} stroke="none" strokeLinejoin="round" pointerEvents="none">
        {ends[cap]}
      </marker>)}</defs>}
    <path {...props} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap={simple ? "round" : "butt"}
      markerStart={simple || startCap === "flat" ? undefined : `url(#${id}-0)`}
      markerEnd={simple || endCap === "flat" ? undefined : `url(#${id}-1)`} />
  </>;
}
