import type { MotionKnot as Knot } from "../api/cels/motion";
import { incoming, lineTip } from "../api/path";
import type { Point } from "../api/scene";
import { STRINGS } from "../assets/strings.js";
import { DragDot } from "./ui/drag-dot";

type Props = {
  id: string; zoom: number; nodes: Knot[]; visible: Knot[]; motion?: boolean; line?: boolean;
  onWaypoint?: (index: number, point: Point, drop: boolean, separate: boolean) => void;
  change: (index: number, node: Knot, drop: boolean) => void; cancel: () => void;
};

export function PathAnchors({ id, zoom, nodes, visible, motion, line, onWaypoint, change, cancel }: Props) {
  const original = nodes;
  if (visible.length !== nodes.length) nodes = visible;
  return <>
    {visible.map(({ x, y, handle }, index) => {
      const saved = nodes[index];
      const fixed = motion && (index === 0 || index === nodes.length - 1);
      const move = (delta: Point, drop: boolean, constrain: boolean, separate: boolean) => {
        const base = onWaypoint ? original[index] : saved;
        const end = lineTip(base, { x: base.x + delta.x / zoom, y: base.y + delta.y / zoom }, constrain);
        if (onWaypoint) onWaypoint(index, end, drop, separate);
        else change(index, { ...saved, ...end }, drop);
      };
      return <g key={index} transform={`translate(${x} ${y}) scale(${1 / zoom})`}>
        {[-1, 1].map(sign => {
          const segment = sign < 0 ? saved : nodes[index + 1];
          if (segment?.straight || segment?.move) return null;
          const offset = sign < 0 ? incoming(visible[index]) : handle;
          const base = sign < 0 ? incoming(saved) : saved.handle;
          if (!offset || !base || (!base.x && !base.y)) return null;
          const dx = offset.x * zoom, dy = offset.y * zoom;
          return <g key={sign}>
            <line x2={dx} y2={dy} className="stroke-object-focus" />
            <DragDot tangent id={id} label={STRINGS.editor.tangent} x={dx} y={dy} onCancel={() => cancel()}
              onDrag={(delta, drop, constrain, separate) => {
                const tip = lineTip({ x: 0, y: 0 }, { x: base.x + delta.x / zoom, y: base.y + delta.y / zoom }, constrain);
                const independent = separate || (motion ? fixed || saved.independent : !!saved.incoming);
                if (!independent) {
                  const handle = sign > 0 ? tip : { x: -tip.x, y: -tip.y };
                  change(index, { ...saved, handle, incoming: undefined }, drop);
                } else {
                  const control = sign < 0 ? { incoming: tip } : { handle: tip, incoming: incoming(saved) ?? { x: 0, y: 0 } };
                  change(index, { ...saved, ...control, ...(motion && !fixed && { independent: true }) }, drop);
                }
              }} />
          </g>;
        })}
        {!fixed && <g onDoubleClick={event => {
          event.stopPropagation();
          if (line) return;
          const smooth = handle?.x || handle?.y || incoming(saved);
          const before = saved.move ? saved : nodes[index - 1] ?? saved;
          const after = nodes[index + 1]?.move ? saved : nodes[index + 1] ?? saved;
          const angle = Math.atan2(after.y - before.y, after.x - before.x);
          const length = Math.min(32 / zoom, Math.hypot(after.x - before.x, after.y - before.y) / 6 || 32 / zoom);
          change(index, {
            ...saved, ...(motion && { independent: undefined }), incoming: undefined,
            handle: smooth ? undefined : { x: length * Math.cos(angle), y: length * Math.sin(angle) },
          }, true);
        }}>
          <DragDot id={id} waypoint={!!onWaypoint} label={onWaypoint
            ? saved.move || nodes[index+1]?.move ? STRINGS.animation.joinWaypoint : STRINGS.animation.splitWaypoint
            : STRINGS.editor.anchor} x={0} y={0} marked onDrag={move} onCancel={() => cancel()} />
        </g>}
      </g>;
    })}
  </>;
}
