import { SHORTCUTS } from "../../shotcuts.js";
import { useRef } from "react";
import type { Point } from "../../api/scene";

type Props = Point & {
  label: string;
  id: string;
  marked?: boolean;
  tangent?: boolean;
  waypoint?: boolean;
  onDrag: (delta: Point, drop: boolean, constrain: boolean, separate: boolean) => void;
  onCancel: () => void;
};

export function DragDot({ id, x, y, label, marked, tangent, waypoint, onDrag, onCancel }: Props) {
  const start = useRef<(Point & { separate: boolean }) | null>(null);
  return <g transform={`translate(${x} ${y})`}>
    <circle r={4} className="stroke-object-focus fill-handle" />
    {marked && <circle r={1.7} className="fill-object-focus" />}
    <circle data-object={id} aria-label={label} r={6} fill="transparent" pointerEvents="all" className="cursor-crosshair"
      onPointerDownCapture={event => {
        if (event.button !== 0 || (!tangent && !waypoint && event[SHORTCUTS.components.canvas.duplicate])) return;
        event.stopPropagation();
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        const keys = SHORTCUTS.components.canvas;
        start.current = { x: event.clientX, y: event.clientY, separate: event[waypoint ? keys.splitWaypoint : keys.separateTangent] };
      }}
      onPointerMove={event => {
        if (start.current) onDrag({ x: event.clientX - start.current.x, y: event.clientY - start.current.y }, false, event[SHORTCUTS.components.canvas.constrainLine], start.current.separate);
      }}
      onPointerUp={event => {
        const origin = start.current;
        start.current = null;
        if (!origin) return;
        if (origin.x === event.clientX && origin.y === event.clientY) onCancel();
        else onDrag({ x: event.clientX - origin.x, y: event.clientY - origin.y }, true, event[SHORTCUTS.components.canvas.constrainLine], origin.separate);
      }}
      onLostPointerCapture={() => {
        if (start.current) onCancel();
        start.current = null;
      }}>
      <title>{label}</title>
    </circle>
  </g>;
}
