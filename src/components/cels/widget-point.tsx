import { driveObject } from "../../api/cels/drive";
import { MeasureConnector } from "./relationship";
import { useRef, useContext, type PointerEvent } from "react";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { setDesk } from "../../api/cels/studio";
import { fitHandles, type Widget } from "../../api/cels/widgets";
import { WidgetContext } from "./widget-context";
import { useCel } from "./use-cel";

export function WidgetPoint({
  id,
  value,
  zoom,
  active,
  select,
}: {
  id: string;
  value: Widget;
  zoom: number;
  active: boolean;
  select: () => void;
}) {
  const { modify, change, data, owner, index } = useCel();
  const widgets = useContext(WidgetContext);
  const dispatch = useAppDispatch();
  const objects = useAppSelector((state) => state.slides.objects);
  const box = value.object && objects[value.object];
  const origin = useRef<{ x: number; y: number; point: Widget; others: Widget[] } | undefined>(undefined);
  const connecting = useAppSelector((state) => state.studio.tool === "connect");
  const measure = value.widget === "measure";
  const drag = (event: PointerEvent, live: boolean) => {
    const from = origin.current;
    if (!from || measure) return;
    const dx = (event.clientX - from.x) / zoom,
      dy = (event.clientY - from.y) / zoom;
    const point = from.point;
    const driven = driveObject(data, owner, index, objects, { handle: id }, point, { x: dx, y: dy });
    if (driven) {
      dispatch(setDesk({ widgetDraft: live ? driven : undefined }));
      if (!live) change(driven.id, driven.value);
      return;
    }
    if (box && point.object && !point.locks.x && !point.locks.y) {
      const pose = fitHandles(box, [...from.others, { ...point, x: point.x + dx, y: point.y + dy }]);
      const value = from.others.length ? pose : { x: pose.x, y: pose.y };
      dispatch(setDesk({ widgetDraft: live ? { id: point.object, value } : undefined }));
      if (!live) change(point.object, value);
      return;
    }
    const x = point.x + dx,
      y = point.y + dy;
    const next = { ...point, x, y, locks: point.object ? { x: true, y: true } : point.locks };
    dispatch(setDesk({ widgetDraft: live ? { id, value: next } : undefined }));
    if (!live)
      modify((_, step) => {
        step.changes[id] = next;
      });
  };
  return (
    <g transform={`translate(${value.x} ${value.y}) scale(${1 / zoom})`}>
      <WidgetGlyph measure={!!measure} active={!!active} />
      {connecting && measure && !!value.distance && <MeasureConnector id={id} zoom={zoom} />}
      <circle
        r={9}
        pointerEvents={connecting && measure ? "none" : "all"}
        stroke="none"
        className="cursor-pointer"
        onPointerDownCapture={(e) => {
          if (e.button) return;
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          origin.current = {
            x: e.clientX,
            y: e.clientY,
            point: value,
            others: [...widgets.values()].filter((h) => h !== value && h.object === value.object),
          };
        }}
        onPointerMove={(e) => drag(e, true)}
        onLostPointerCapture={() => {
          origin.current = undefined;
          dispatch(setDesk({ widgetDraft: undefined }));
        }}
        onPointerUp={(e) => {
          if (!origin.current) return;
          if (measure || Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) < 3) select();
          else drag(e, false);
        }}
      />
    </g>
  );
}

export function WidgetGlyph({ measure = false, active = false }) {
  return measure ? (
        <rect width={12} height={8} x={-6} y={-4} rx={2} className={active ? "fill-tool-active" : "fill-tray"} />
      ) : (
        <g className="fill-tray">
          <circle r={7} strokeWidth={1.25} />
          <circle r={3.25} strokeWidth={1.25} className={active ? "fill-tool-active" : "fill-tray"} />
        </g>
      );
}
