import { useId, useMemo, type SVGAttributes } from "react";
import { pathMarker } from "../api/path-marker";
import type { ObjectStyle } from "../api/style";

type Props = SVGAttributes<SVGElement> & {
  paint: Pick<ObjectStyle, "startCap" | "endCap" | "startCapSize" | "endCapSize" | "stroke" | "strokeWidth" | "strokeJoin" | "miterLimit">;
  closed?: boolean;
  ellipse?: { cx:number; cy:number; rx:number; ry:number };
};

// SVG resolves endpoint tangents for lines and curves, including when reversed.
export function PathStroke({ paint, closed, ellipse, d, ...props }: Props) {
  const id = useId().replace(/:/g, "");
  const { startCap = "round", endCap = "round", stroke, strokeWidth } = paint;
  const simple = closed || (startCap === "round" && endCap === "round");
  const start = pathMarker(startCap, paint.startCapSize), end = pathMarker(endCap, paint.endCapSize);
  const markers = simple ? [] : [start, end];
  const dash = useMemo(() => {
    if (!d || simple || !strokeWidth || !(start.inset || end.inset)) return;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    const length = path.getTotalLength();
    const gap = start.inset * strokeWidth;
    return `0 ${gap} ${Math.max(0, length - gap - end.inset * strokeWidth)} ${length + 1}`;
  }, [d, simple, strokeWidth, start.inset, end.inset]);
  if (ellipse) return <ellipse {...props} {...ellipse} stroke={stroke} strokeWidth={strokeWidth} />;
  return <>
    {!simple && <defs>{markers.map(({ d, ellipse, inset }, i) => (d || ellipse) &&
      <marker key={i} id={`${id}-${i}`} markerUnits="strokeWidth" orient="auto-start-reverse"
        viewBox="-8 -4 12 8" markerWidth={12} markerHeight={8} refX={0} refY={0}
        color={stroke} fill={stroke} stroke="none" strokeLinejoin="round" pointerEvents="none">
        {ellipse ? <ellipse rx={ellipse[0]} ry={ellipse[1]} /> :
          (i ? endCap : startCap) === "arrow" ? <path d={d} fill="none" stroke="currentColor"
            strokeWidth={1} strokeLinecap="round" strokeLinejoin={inset ? "miter" : "round"} /> : <path d={d} />}
      </marker>)}</defs>}
    <path d={d} strokeDasharray={dash} {...props} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin={paint.strokeJoin ?? "round"} strokeMiterlimit={paint.miterLimit ?? 10} strokeLinecap={simple ? "round" : "butt"}
      markerStart={simple || startCap === "flat" ? undefined : `url(#${id}-0)`}
      markerEnd={simple || endCap === "flat" ? undefined : `url(#${id}-1)`} />
  </>;
}
