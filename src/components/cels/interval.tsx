import { useRef } from "react";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { animate, seek } from "../../api/cels/studio";
import { editPath, setSelection } from "../../api/slides";
import { sample } from "../../api/cels/preview";
import { splitCel } from "../../api/cels/author";
import { eased } from "../../api/cels/timing";
import { STRINGS } from "../../assets/strings.js";
import { useCel } from "./use-cel";

export function Interval({ at, progress }: { at: number; progress?: number }) {
  const dispatch = useAppDispatch();
  const { owner, data, transition } = useCel(at);
  const { base, inspect, draft, positions, pending } = useAppSelector(state => state.studio);
  const drag = useRef<{ start: number; moved: boolean } | null>(null);
  const select = (progress?: number) => {
    dispatch(editPath(null));
    dispatch(setSelection([]));
    dispatch(seek({ owner, index: at, progress, inspect: progress === undefined && inspect !== at }));
  };
  const fraction = (e: React.PointerEvent | React.MouseEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
  };
  const cut = !transition || transition.ease === "cut";
  return <button type="button" data-interval={at} title={STRINGS.animation.scrubbing}
    aria-label={STRINGS.animation.transition + " " + at} aria-pressed={inspect === at}
    className="group relative grid h-9 w-8 touch-none cursor-pointer items-center active:cursor-ew-resize"
    onClick={e => { if (!e.detail) select(); }}
    onPointerDown={e => {
      if (e.button || !e.isPrimary) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { start: e.clientX, moved: false };
    }}
    onPointerMove={e => {
      const gesture = drag.current;
      if (!gesture || !e.isPrimary || (!gesture.moved && Math.abs(gesture.start - e.clientX) < 3)) return;
      if (!gesture.moved) select(fraction(e));
      else dispatch(seek({ owner, index: at, progress: fraction(e) }));
      gesture.moved = true;
    }}
    onPointerUp={e => {
      if (!drag.current || !e.isPrimary) return;
      if (!drag.current.moved) select();
      drag.current = null;
    }}
    onLostPointerCapture={() => { drag.current = null; }}
    onDoubleClick={async e => {
      if (draft || pending) return;
      const p = Math.min(0.99, Math.max(0.01, fraction(e)));
      const [before, middle] = await Promise.all([sample(base, { owner, index: at - 1 }, 1, positions), sample(base, { owner, index: at }, eased(transition, p), positions)]);
      const next = structuredClone(data);
      splitCel(next, owner, at, p, before, middle);
      dispatch(animate(next));
      dispatch(seek({ owner, index: at, focused: true }));
    }}>
    <span className={`border-t-2 border-tray-edge group-hover:border-tool-active group-aria-pressed:border-tool-active ${cut ? "border-dotted" : ""}`} />
    {progress === undefined && <span aria-hidden className="pointer-events-none absolute left-1/2 size-1.5 -translate-x-1/2 rounded-full border border-tool-active/60 bg-tray group-hover:border-tool-active group-aria-pressed:border-tool-active group-aria-pressed:bg-tool-active" />}
    {progress !== undefined && <span className="absolute h-5 w-0.5 bg-tool-active" style={{ left: progress * 100 + "%" }} />}
  </button>;
}
