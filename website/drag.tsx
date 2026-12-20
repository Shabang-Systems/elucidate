import { useRef, type ReactNode } from "react";
import { SHORTCUTS } from "../src/shotcuts.js";

export type Point = { x: number; y: number };

export function Draggable({ at, label, move, children }: {
  at: Point; label: string; move?: (point: Point) => void; children: ReactNode;
}) {
  const start = useRef<(Point & { matrix: DOMMatrix }) | null>(null);
  if (!move) return <g transform={`translate(${at.x} ${at.y})`}>{children}</g>;
  return <g transform={`translate(${at.x} ${at.y})`} tabIndex={0} role="button" aria-label={label}
    className="draggable touch-none cursor-grab active:cursor-grabbing"
    onPointerDown={event => {
      if (!event.isPrimary || event.button) return;
      const target = event.currentTarget;
      const matrix = target.ownerSVGElement!.getScreenCTM()!.inverse();
      const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
      start.current = { x: p.x - at.x, y: p.y - at.y, matrix };
      target.setPointerCapture(event.pointerId);
      move(at);
    }}
    onPointerMove={event => {
      const offset = start.current;
      if (!offset || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(offset.matrix);
      move({ x: p.x - offset.x, y: p.y - offset.y });
    }}
    onLostPointerCapture={() => { start.current = null; }}
    onKeyDown={event => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        move(at);
        return;
      }
      const index = SHORTCUTS.views.editor.nudge.findIndex(key => "arrow" + key === event.key.toLowerCase());
      if (index < 0) return;
      event.preventDefault();
      const step = event.shiftKey ? 40 : 8;
      move({ x: at.x + [-step, step, 0, 0][index], y: at.y + [0, 0, -step, step][index] });
    }}>{children}</g>;
}
