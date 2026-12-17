import { useState } from "react";
import { createPortal } from "react-dom";
import { Diamond as Icon } from "lucide-react";
import { useAppSelector } from "../../api/store";
import { selectItemMap } from "../../views/Editor/layout";
import { labelFor, unset } from "../../api/cels/handles";
import { field, assignField, properties } from "../../api/cels/values";
import { STRINGS } from "../../assets/strings.js";
import { useCel } from "./use-cel";
import type { Point } from "../../api/scene";

export function Diamond({ path, object }: { path: string; object?: string }) {
  const enabled = useAppSelector(state => state.studio.enabled);
  const ids = useAppSelector(state => state.slides.viewport.selection.ids);
  const target = object ?? (ids.length === 1 && ids[0]);
  return enabled && target ? <Port path={path} object={target} /> : null;
}

function Port({ path, object }: { path: string; object: string }) {
  const { modify, owner, transition } = useCel();
  const item = useAppSelector(selectItemMap).get(object);
  const objects = useAppSelector(state => state.slides.objects);
  const value = objects[object];
  const slide = useAppSelector(state => state.slides.slides[object]);
  const { x, y, zoom } = useAppSelector(state => state.slides.viewport);
  const [wire, setWire] = useState<{ from: Point; to: Point }>();
  const keyed = field(transition?.changes[object], path) !== undefined;
  const label = STRINGS.animation.pin.replace("{property}", labelFor(path));
  if (!item) return null;
  return <button type="button" data-port={path} data-source={object} aria-label={label} title={label}
    className="grid size-3.5 shrink-0 touch-none cursor-crosshair place-items-center text-tool-active"
    onPointerDownCapture={event => {
      if (event.button) return;
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      const from = { x: event.clientX, y: event.clientY };
      setWire({ from, to: from });
    }}
    onPointerMove={e => { if (wire) setWire({ from: wire.from, to: { x: e.clientX, y: e.clientY } }); }}
    onLostPointerCapture={() => setWire(undefined)}
    onPointerUp={e => {
      if (!wire) return;
      setWire(undefined);
      const { clientX: px, clientY: py } = e;
      const hit = document.elementFromPoint(px, py)?.closest<HTMLElement>("[data-port],[data-object]");
      const target = hit?.dataset.source ?? hit?.dataset.object;
      const property = hit?.dataset.port ?? path;
      if (Math.hypot(px - wire.from.x, py - wire.from.y) < 4) {
        modify((_, t) => {
          const change = t.changes[object] ??= {};
          if (keyed) unset(change, path);
          else assignField(change, path, value ? field(properties(value), path) : path === "opacity" ? slide?.opacity ?? 1 : slide?.background ?? "#FFFFFF");
        });
      } else if (target && (target !== object || property !== path)) {
        const other = objects[target];
        // A position dropped on the object keeps its current spacing. An
        // explicit destination diamond binds only that field, as before.
        if (!hit?.dataset.port && value && other && (path === "x" || path === "y")) {
          modify((_, step) => {
            for (const axis of ["x", "y"] as const) step.connect.push({
              id: crypto.randomUUID(), source: object, target, property: axis, offset: other[axis] - value[axis],
            });
          });
        } else {
          modify((_, t) => t.connect.push({ id: crypto.randomUUID(), source: object, target, property: path, targetProperty: property, offset: 0 }));
        }
      } else if (!document.elementFromPoint(px, py)?.closest("[data-properties]")) {
        modify((a, _, start) => a.handles.push({ id: crypto.randomUUID(), object, owner, property: path, start,
          x: (px - x) / zoom - item.x, y: (py - y) / zoom - item.y }));
      }
    }}>
    <Icon size={11} fill={keyed ? "currentColor" : "none"} />
    {wire && createPortal(<svg data-animation="true" className="pointer-events-none fixed inset-0 z-50 size-full">
      <line x1={wire.from.x} y1={wire.from.y} x2={wire.to.x} y2={wire.to.y} className="stroke-tool-active" strokeDasharray="3 3" />
    </svg>, document.body)}
  </button>;
}
