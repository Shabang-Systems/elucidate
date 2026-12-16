import type { Snap } from "../api/alignment";
import type { Box } from "../api/scene";

export default function AlignmentGuides({ snap, box, zoom }: { snap: Snap; box: Box; zoom: number }) {
  const tick = 3 / zoom;
  return (
    <g className="pointer-events-none fill-none stroke-alignment" strokeWidth={1}>
      {(["x", "y"] as const).map(axis => {
        const match = snap[axis];
        if (!match) return null;
        const [at, start, end] = match.anchor;
        const cross = axis === "x" ? "y" : "x";
        if (match.spacing) {
          const center = match.spacing.cross + snap.base[cross];
          return <g key={axis} transform={axis === "y" ? "matrix(0 1 1 0 0 0)" : undefined}>
            {match.spacing.gaps.map(([a, b], index) => {
              const left = a + snap.base[axis];
              const right = b + snap.base[axis];
              return <path key={index} vectorEffect="non-scaling-stroke"
                d={`M${left} ${center}H${right} M${left} ${center - tick}v${2 * tick} M${right} ${center - tick}v${2 * tick}`} />;
            })}
          </g>;
        }
        const line = at + snap.base[axis];
        const from = Math.min(start + snap.base[cross], snap.origin[cross]);
        const to = Math.max(end + snap.base[cross], snap.origin[cross] + (axis === "x" ? box.height : box.width));
        return <path key={axis} vectorEffect="non-scaling-stroke"
          transform={axis === "y" ? "matrix(0 1 1 0 0 0)" : undefined}
          d={`M${line} ${from}V${to} M${line - tick} ${from}h${2 * tick} M${line - tick} ${to}h${2 * tick}`} />;
      })}
    </g>
  );
}
