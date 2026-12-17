import { useState } from "react";
import { useAppDispatch } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { previewField } from "../../api/slides";
import { DragDot } from "../ui/drag-dot";
import type { Item } from "../scene";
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
