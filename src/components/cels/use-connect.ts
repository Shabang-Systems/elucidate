import { useEffect, useState, type PointerEvent } from "react";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { setSelection } from "../../api/slides";
import { selectGroups } from "../../api/groups";
import { emphasisKind, setEmphasis } from "../../api/cels/author";
import { snapLink, objectLink } from "../../api/cels/links";
import { setDesk } from "../../api/cels/studio";
import { STRINGS } from "../../assets/strings.js";
import type { Item } from "../scene";
import { linkTiming, setLinkTiming } from "../../api/cels/timing";
import { useCel } from "./use-cel";

const s = STRINGS.animation;
type Gesture = { start: Item; target?: Item; x: number; y: number; px: number; py: number };

export function useConnect(items: Map<string, Item>, before?: Item[]) {
  const dispatch = useAppDispatch();
  const { owner, index, modify } = useCel();
  const { slide, link, enabled, tool, progress } = useAppSelector(state => state.studio);
  const { zoom, x, y } = useAppSelector(state => state.slides.viewport);
  const groups = useAppSelector(selectGroups);
  const [gesture, setGesture] = useState<Gesture>();
  useEffect(() => { setGesture(undefined); }, [owner, index, tool, enabled]);
  const connectHint = index ? s.connectHint : s.connectInitial;
  const hint = tool === "visibility" ? s.visibilityHint
    : tool === "handle" ? s.placeHandle
    : tool === "measure" ? s.placeMeasure
    : tool === "emphasis" ? (index ? s.placeEmphasis : s.emphasisInitial)
    : tool === "connect" ? (gesture?.target ? s.pickTarget : connectHint)
    : undefined;
  const snap = (event: PointerEvent, previous: boolean) => {
    const list = previous ? before ?? [] : Array.from(items.values());
    const candidates = list.filter(i => i.parent === slide && (!groups.scope || groups.inside.has(i.id)));
    return snapLink(candidates, { x: (event.clientX - x)/zoom, y: (event.clientY - y)/zoom }, 12/zoom);
  };
  return {
    gesture, hint,
    onPointerDownCapture(event: PointerEvent<HTMLDivElement>) {
      if ((link && !index) || !enabled || event.button || progress !== undefined || !(event.target instanceof Element) || event.target.closest("[data-cel-control]")) return;
      dispatch(setDesk({ focused: false, inspect: undefined }));
      if (tool === "emphasis" && !link) {
        event.stopPropagation();
        event.preventDefault();
        if (!index) return;
        const target = snap(event, false);
        if (!target) return;
        modify((_, step) => {
          const patch = step.changes[target.id];
          if (!emphasisKind(patch?.emphasisTiming ?? patch?.timing)) setEmphasis(step, target.id, "blinks", 1);
        });
        dispatch(setDesk({ tool: undefined }));
        return;
      }
      if (tool !== "connect") return;
      event.stopPropagation();
      event.preventDefault();
      if (!index) return;
      const start = snap(event, true);
      if (!start) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      setGesture({ start, x: event.clientX, y: event.clientY, px: event.clientX, py: event.clientY });
    },
    onPointerMoveCapture(event: PointerEvent) {
      if (gesture) setGesture({ ...gesture, target: snap(event, false), x: event.clientX, y: event.clientY });
    },
    onPointerUpCapture(event: PointerEvent) {
      if (!gesture) return;
      const target = snap(event, false);
      if (target && Math.hypot(event.clientX - gesture.px, event.clientY - gesture.py) >= 4 &&
          (target.id !== gesture.start.id || target.content?.kind === "text")) {
        const link = objectLink(gesture.start, target);
        modify((data, step, key) => {
          const route = data.slideLinks?.[key];
          if (route) {
            route.effect = { kind: "morph" };
            if (linkTiming(step, route.to).ease === "cut") {
              setLinkTiming(step, route.to, {ease: "ease", duration: .6}, route.to);
            }
          }
          step.morphs = step.morphs.filter(m => m.to !== link.to && (m.from !== link.from || m.copy));
          step.morphs.push(link);
          if (step.changes[link.to]) delete step.changes[link.to].unlinked;
        });
        dispatch(setSelection([]));
        dispatch(setDesk({ tool: undefined }));
      }
      setGesture(undefined);
    },
    onLostPointerCaptureCapture() { setGesture(undefined); },
    onPointerCancelCapture() { setGesture(undefined); },
  };
}
