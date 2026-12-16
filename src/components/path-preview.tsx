import { incoming, pathData, type Knot } from "../api/path";
import type { Point } from "../api/scene";
import { defaultPath } from "../api/style";

type Props = { existing: number; nodes: Knot[]; cursor: Point | null; zoom: number; pen: boolean };

export function PathPreview({ nodes, cursor, zoom, pen, existing }: Props) {
  if (!nodes.length) return null;
  const close = cursor && nodes.length >= 3 && Math.hypot(cursor.x - nodes[0].x, cursor.y - nodes[0].y) * zoom <= 7;
  const tip = close ? nodes[0] : cursor;
  return <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={pathData(existing ? nodes.slice(existing - 1) : nodes, false)} stroke={defaultPath.stroke} strokeWidth={defaultPath.strokeWidth} />
    {pen && tip && <path d={pathData([nodes[nodes.length - 1], tip], false)}
      className="stroke-object-focus" strokeWidth={1 / zoom} />}
    {pen && nodes.map(({ x, y, handle }, i) => (i === 0 || i >= existing - 1) &&
      <g key={i} transform={`translate(${x} ${y})`} className="stroke-object-focus fill-handle" strokeWidth={1 / zoom}>
        {[incoming(nodes[i]), handle].map((h, side) => h && <g key={side}>
          <line x2={h.x} y2={h.y} />
          <circle cx={h.x} cy={h.y} r={2.5 / zoom} />
        </g>)}
        <circle r={(i === 0 && close ? 5 : 3) / zoom} />
      </g>)}
  </g>;
}
