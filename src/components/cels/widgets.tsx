import { WidgetPlacement } from "./widget-placement";
import { WidgetPoint } from "./widget-point";
import { WidgetPanel } from "./widget-panel";
import { useContext, useEffect, useState } from "react";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { setSelection } from "../../api/slides";
import type { Item } from "../scene";
import { WidgetContext } from "./widget-context";
type Props = { surface: Item; zoom: number; items: Map<string, Item> };

export function Widgets({ surface, zoom, items }: Props) {
  const widgets = useContext(WidgetContext);
  const tool = useAppSelector((state) => state.studio.tool);
  const dispatch = useAppDispatch();
  const [selected, select] = useState<string>();
  useEffect(() => {
    if (!selected) return;
    const outside = (e: globalThis.PointerEvent) => {
      if (e.target instanceof Element && !e.target.closest("[data-attachment],[data-properties]")) select(undefined);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [selected]);
  const current = selected && widgets.get(selected);
  return (
    <g transform={`translate(${surface.x} ${surface.y})`} className="stroke-tool-active" fill="none">
      {Array.from(widgets, ([id, w]) => {
        const a = widgets.get(w.a!),
          b = widgets.get(w.b!);
        return (
          <g key={id} data-attachment={id} data-widget={w.widget}>
            {a && b && <line pointerEvents="none" x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeOpacity={0.55} strokeWidth={1 / zoom} />}
            <g
              transform={
                w.widget === "measure" && (w.distance ?? 0) * zoom < 25 ? `translate(0 ${-17 / zoom})` : undefined
              }
            >
              <WidgetPoint
                id={id}
                value={w}
                zoom={zoom}
                active={selected === id}
                select={() => {
                  dispatch(setSelection([]));
                  select(selected === id ? undefined : id);
                }}
              />
            </g>
          </g>
        );
      })}
      {(tool === "handle" || tool === "measure") && (
        <WidgetPlacement tool={tool} surface={surface} items={items} zoom={zoom} select={select} />
      )}
      {!tool && selected && current && <WidgetPanel id={selected} widget={current} close={() => select(undefined)} />}
    </g>
  );
}
