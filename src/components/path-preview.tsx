import { pathData, type Knot } from "../api/path";
import type { Point } from "../api/scene";
import { defaultPath } from "../api/style";

type Props = { nodes: Knot[]; cursor: Point | null; zoom: number; pen: boolean };

export function PathPreview({ nodes, cursor, zoom, pen }: Props) {
  if (!nodes.length) return null;
  const close = cursor && nodes.length >= 3 && Math.hypot(cursor.x - nodes[0].x, cursor.y - nodes[0].y) * zoom <= 7;
  const tip = close ? nodes[0] : cursor;
  return <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={pathData(nodes, false)} stroke={defaultPath.stroke} strokeWidth={defaultPath.strokeWidth} />
    {pen && tip && <path d={pathData([nodes[nodes.length - 1], tip], false)}
      className="stroke-object-focus" strokeWidth={1 / zoom} />}
    {pen && nodes.map(({ x, y, handle }, i) =>
      <g key={i} transform={`translate(${x} ${y})`} className="stroke-object-focus fill-handle" strokeWidth={1 / zoom}>
        {handle && <>
          <line x1={-handle.x} y1={-handle.y} x2={handle.x} y2={handle.y} />
          <circle cx={-handle.x} cy={-handle.y} r={2.5 / zoom} />
          <circle cx={handle.x} cy={handle.y} r={2.5 / zoom} />
        </>}
        <circle r={(i === 0 && close ? 5 : 3) / zoom} />
      </g>)}
  </g>;
}
