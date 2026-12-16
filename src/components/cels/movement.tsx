import { useState } from "react";
import { useAppDispatch } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { previewField } from "../../api/slides";
import { DragDot } from "../ui/drag-dot";
import type { Item } from "../scene";
import type { Point } from "../../api/scene";
import { SelectableEdge } from "./edge";
import { useCel } from "./use-cel";

export function Rotation({ item, zoom }: { item: Item; zoom: number }) {
  const dispatch = useAppDispatch();
  const { change } = useCel();
  const [initial, setInitial] = useState<number>();
  const radius = item.height * zoom / 2 + 25;
  const angle = item.rotation ?? 0;
  return <g data-cel-control="" transform={`translate(${item.x + item.width/2} ${item.y + item.height/2}) scale(${1/zoom}) rotate(${angle})`}>
    <path d={`M0 ${24-radius} V${-radius}`} className="stroke-object-focus" />
    <DragDot id={item.id} label={STRINGS.animation.rotation} x={0} y={-radius} marked
      onCancel={() => {
        if (initial !== undefined) dispatch(previewField({ id: item.id, path: "rotation", value: initial }));
        setInitial(undefined);
      }}
      onDrag={(delta, drop, shift) => {
        if (initial === undefined) setInitial(angle);
        const start = (initial ?? angle) * Math.PI/180;
        const degrees = Math.atan2(Math.sin(start)*radius + delta.x, Math.cos(start)*radius - delta.y) * 180/Math.PI;
        const value = shift ? Math.round(degrees / 15) * 15 : degrees;
        if (drop) { change(item.id, { rotation: value }); setInitial(undefined); }
        else dispatch(previewField({ id: item.id, path: "rotation", value }));
      }} />
  </g>;
}

export function MotionPath({ item, previous, zoom, preview }: { item: Item; previous: Item; zoom: number; preview?: boolean }) {
  const { transition, change, modify } = useCel();
  const [draft, setDraft] = useState<Point>();
  const saved = transition?.changes[item.id]?.motion ?? { x: 0, y: 0 };
  const start = { x: previous.x + previous.width/2, y: previous.y + previous.height/2 };
  const end = { x: item.x + item.width/2, y: item.y + item.height/2 };
  const x = (start.x + end.x)/2 + (draft ?? saved).x;
  const y = (start.y + end.y)/2 + (draft ?? saved).y;
  const path = `M${start.x} ${start.y} Q${x} ${y} ${end.x} ${end.y}`;
  const edge = (marker?: React.ReactNode) => <SelectableEdge path={path} label={STRINGS.animation.motion}
    remove={() => modify((_, step) => {
      const patch = step.changes[item.id] ??= {};
      patch.unlinked = true;
      delete patch.motion;
    })}>{marker}</SelectableEdge>;
  if (preview) {
    // The tangent at the midpoint of a quadratic is parallel to the chord.
    const angle = Math.atan2(end.y - start.y, end.x - start.x) * 180 / Math.PI;
    const midX = (start.x + 2*x + end.x)/4, midY = (start.y + 2*y + end.y)/4;
    return edge(<path data-motion={item.id} pointerEvents="none" stroke="currentColor" fill="none"
      transform={`translate(${midX} ${midY}) rotate(${angle}) scale(${1/zoom})`}
      d="M-4 -4 L1 0 L-4 4" strokeWidth={1.5} strokeLinejoin="round" />);
  }
  return <g data-cel-control="">
    {!transition?.changes[item.id]?.unlinked && edge()}
    <path pointerEvents="none" d={`M${start.x} ${start.y} L${x} ${y} L${end.x} ${end.y}`} strokeDasharray="3 4" fill="none" className="stroke-object-hover" vectorEffect="non-scaling-stroke" />
    <g transform={`translate(${x} ${y}) scale(${1/zoom})`}>
      <DragDot id={item.id} label={STRINGS.animation.motion} x={0} y={0} onCancel={() => setDraft(undefined)}
        onDrag={(d, drop) => {
          const motion = { x: saved.x + d.x/zoom, y: saved.y + d.y/zoom };
          if (drop) change(item.id, { motion, unlinked: false });
          setDraft(drop ? undefined : motion);
        }} />
    </g>
  </g>;
}
