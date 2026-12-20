import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { Point } from "../../api/scene";

export function EdgeStroke({ path, start, end, zoom, open, interactive, motion, children }: {
  path: string;
  start: Point;
  end: Point;
  zoom: number;
  open?: boolean;
  interactive?: boolean;
  motion?: string;
  children?: ReactNode;
}) {
  const stroke = useRef<SVGPathElement>(null);
  const marker = useRef<SVGGElement>(null);
  const hasMarker = !!motion || !!children;
  useLayoutEffect(() => {
    if (!marker.current || !stroke.current) return;
    // Half the arc length keeps the icon centered even on a steep curve.
    const line = stroke.current;
    const half = path ? line.getTotalLength() / 2 : 0;
    const mid = half ? line.getPointAtLength(half) : end;
    let angle = 0;
    if (half && motion) {
      const a = line.getPointAtLength(half - 0.5/zoom);
      const b = line.getPointAtLength(half + 0.5/zoom);
      angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    }
    marker.current.setAttribute("transform", `translate(${mid.x} ${mid.y}) rotate(${angle}) scale(${1/zoom})`);
  }, [path, end.x, end.y, zoom, motion, hasMarker]);
  return <>
    <path ref={stroke} d={path} fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke"
      strokeWidth={open ? 2 : 1} strokeDasharray={open ? undefined : "3 3"} pointerEvents="none" />
    <path d={path} fill="none" stroke="transparent" strokeWidth={12} vectorEffect="non-scaling-stroke"
      pointerEvents={interactive ? "stroke" : "none"} />
    {path && <g fill="currentColor" pointerEvents="none">
      <circle cx={start.x} cy={start.y} r={2.5/zoom} />
      <circle cx={end.x} cy={end.y} r={2.5/zoom} />
    </g>}
    {hasMarker && <g ref={marker}>
      {motion ? <path data-motion={motion} pointerEvents="none" stroke="currentColor" fill="none"
        d="M-4 -4 L1 0 L-4 4" strokeWidth={1.5} strokeLinejoin="round" /> : children}
    </g>}
  </>;
}
