import { STRINGS } from "../assets/strings.js";
import { useRef, type PointerEvent } from "react";
import { beginStroke, splitSegment } from "../api/bend";
import type { Knot } from "../api/path";
import { SHORTCUTS } from "../shotcuts.js";

type Split = ReturnType<typeof splitSegment>;
type Props = {
  path: string; nodes: Knot[]; closed: boolean; zoom: number;
  update: (nodes: Knot[], drop: boolean, split?: Split) => void;
  cancel: () => void;
};

const point = (event: PointerEvent<SVGPathElement>) =>
  new DOMPoint(event.clientX, event.clientY).matrixTransform(event.currentTarget.getScreenCTM()!.inverse());

export function BendStroke({ path, nodes, closed, zoom, update, cancel }: Props) {
  const gesture = useRef<{ pointerId: number } & ReturnType<typeof beginStroke> | null>(null);
  return <path d={path} fill="none" stroke="transparent" strokeWidth={14/zoom} pointerEvents="stroke" className="cursor-crosshair"
    onPointerDownCapture={event => {
      if (event.button || gesture.current) return;
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      const stroke = beginStroke(nodes, closed, point(event), event[SHORTCUTS.components.canvas.pullAnchor]);
      gesture.current = { pointerId: event.pointerId, ...stroke };
    }}
    onPointerMove={event => {
      if (gesture.current?.pointerId !== event.pointerId) return;
      update(gesture.current.move(point(event), event[SHORTCUTS.components.canvas.constrainLine]), false);
    }}
    onPointerUp={event => {
      if (gesture.current?.pointerId !== event.pointerId) return;
      const { start, move, insert } = gesture.current;
      gesture.current = null;
      const end = point(event);
      if (Math.hypot(end.x - start.x, end.y - start.y) * zoom > 3) {
        update(move(end, event[SHORTCUTS.components.canvas.constrainLine]), true, insert);
      } else {
        const split = insert ?? splitSegment(nodes, closed, start);
        if (split) update(split.nodes, true, split);
        else cancel();
      }
    }}
    onLostPointerCapture={() => {
      if (gesture.current) cancel();
      gesture.current = null;
    }}>
    <title>{STRINGS.editor.editCurve}</title>
  </path>;
}
