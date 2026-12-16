import { useEffect, useState, type PointerEvent } from "react";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { setSelection } from "../../api/slides";
import { selectGroups } from "../../api/groups";
import { snapLink, objectLink } from "../../api/cels/links";
import { showAt } from "../../api/cels/author";
import { setDesk } from "../../api/cels/studio";
import { STRINGS } from "../../assets/strings.js";
import type { Item } from "../scene";
import { useCel } from "./use-cel";

const s = STRINGS.animation;
type Gesture = { start: Item; target?: Item; x: number; y: number; px: number; py: number };

export function useConnect(items: Map<string, Item>, before?: Item[]) {
  const dispatch = useAppDispatch();
  const { owner, index, modify } = useCel();
  const { slide, enabled, tool, progress } = useAppSelector(state => state.studio);
  const { selection, zoom, x, y } = useAppSelector(state => state.slides.viewport);
  const groups = useAppSelector(selectGroups);
  const [gesture, setGesture] = useState<Gesture>();
  useEffect(() => { setGesture(undefined); }, [owner, index, tool, enabled]);
  const source = selection.ids.length === 1 ? selection.ids[0] : undefined;
  const hint = tool === "constraint" || tool === "connect" ?
    !index && tool === "connect" ? s.start : gesture?.target ? s.pickTarget : s.pickSource :
    tool === "motion" && !index ? s.start : tool && !source && tool !== "show" ? s.choose :
    tool === "handle" ? s.handleHint : undefined;
  const snap = (event: PointerEvent, previous: boolean, skip?: string) => {
    const list = previous ? before ?? [] : Array.from(items.values());
    const candidates = list.filter(i => i.parent === slide && (!groups.scope || groups.inside.has(i.id)));
    return snapLink(candidates, { x: (event.clientX - x)/zoom, y: (event.clientY - y)/zoom }, 12/zoom, skip);
  };
  const link = (from: string, to: string) => {
    const a = tool === "connect" ? before?.find(item => item.id === from) : items.get(from), b = items.get(to);
    if (!a || !b) return;
    if (tool === "constraint" && from !== to) {
      modify((_, t) => {
        for (const property of ["x", "y"] as const) t.connect.push({
          id: crypto.randomUUID(), source: from, target: to, property, offset: b[property] - a[property],
        });
      });
    } else if (tool === "connect" && index) {
      modify((_, t) => {
        t.morphs = t.morphs.filter(m => m.to !== to && (m.from !== from || m.copy));
        t.morphs.push(objectLink(a, b));
        if (t.changes[to]) delete t.changes[to].unlinked;
      });
    }
    dispatch(setSelection([]));
  };
  return {
    gesture, hint,
    onPointerDownCapture(event: PointerEvent<HTMLDivElement>) {
      if (!enabled || event.button || progress !== undefined || !(event.target instanceof Element) || event.target.closest("[data-cel-control]")) return;
      dispatch(setDesk({ focused: false, inspect: undefined }));
      if (!tool) return;
      event.stopPropagation();
      event.preventDefault();
      if (tool === "connect" && !index) return;
      const drawing = tool === "connect" || tool === "constraint";
      const start = drawing ? snap(event, tool === "connect") : undefined;
      const id = drawing ? start?.id : event.target.closest("[data-object]")?.getAttribute("data-object");
      if (!drawing && id && (items.get(id)?.parent !== slide || (groups.scope && !groups.inside.has(id)))) return;
      if (!id) { dispatch(setSelection([])); return; }
      if (tool === "show") modify(a => showAt(a, owner, index, id, items.get(id)?.show === false, event.altKey));
      else if (tool === "handle" || tool === "motion") dispatch(setSelection([id]));
      else if (start) {
        event.currentTarget.setPointerCapture(event.pointerId);
        setGesture({ start, x: event.clientX, y: event.clientY, px: event.clientX, py: event.clientY });
      }
    },
    onPointerMoveCapture(event: PointerEvent) {
      if (gesture) setGesture({ ...gesture, target: snap(event, false, tool === "constraint" ? gesture.start.id : undefined), x: event.clientX, y: event.clientY });
    },
    onPointerUpCapture(event: PointerEvent) {
      if (!gesture) return;
      const target = snap(event, false, tool === "constraint" ? gesture.start.id : undefined);
      if (target && Math.hypot(event.clientX - gesture.px, event.clientY - gesture.py) >= 4 &&
          (target.id !== gesture.start.id || target.content?.kind === "text")) {
        link(gesture.start.id, target.id);
      }
      setGesture(undefined);
    },
    onLostPointerCaptureCapture() { setGesture(undefined); },
    onPointerCancelCapture() { setGesture(undefined); },
  };
}
