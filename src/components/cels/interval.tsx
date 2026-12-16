import { useRef } from "react";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { animate, seek, setDesk } from "../../api/cels/studio";
import { sample } from "../../api/cels/preview";
import { splitCel } from "../../api/cels/author";
import { eased } from "../../api/cels/timing";
import { STRINGS } from "../../assets/strings.js";
import { useCel } from "./use-cel";

export function Interval({ at, progress }: { at: number; progress?: number }) {
  const dispatch = useAppDispatch();
  const { owner, data, transition } = useCel(at);
  const { base, inspect, draft, positions, pending } = useAppSelector(state => state.studio);
  const start = useRef<number | undefined>(undefined);
  const fraction = (e: React.PointerEvent | React.MouseEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
  };
  const target = draft?.owner === owner && at > draft.index ? at - 1 : at;
  const cut = !transition || transition.ease === "cut";
  return <button type="button" data-interval={at} title={STRINGS.animation.scrubbing}
    aria-label={STRINGS.animation.transition + " " + at} aria-pressed={inspect === at}
    className="group relative grid h-9 touch-none cursor-ew-resize items-center"
    style={{ width: cut ? 24 : Math.max(38, Math.min(100, 30 + transition.duration * 20)) }}
    onClick={e => { if (e.detail === 0) {
      dispatch(seek({ owner, index: at }));
      dispatch(setDesk({ inspect: target }));
    } }}
    onPointerDown={e => {
      if (e.button) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      start.current = e.clientX;
    }}
    onPointerMove={e => {
      if (start.current === undefined || Math.abs(start.current - e.clientX) < 2) return;
      dispatch(seek({ owner, index: at, progress: fraction(e) }));
    }}
    onPointerUp={e => {
      if (start.current === undefined) return;
      if (Math.abs(start.current - e.clientX) < 2) {
        dispatch(seek({ owner, index: at }));
        dispatch(setDesk({ inspect: inspect === at ? undefined : target }));
      }
      start.current = undefined;
    }}
    onPointerCancel={() => { start.current = undefined; }}
    onDoubleClick={async e => {
      if (draft || pending) return;
      const p = Math.min(0.99, Math.max(0.01, fraction(e)));
      const [before, middle] = await Promise.all([sample(base, { owner, index: at - 1 }, 1, positions), sample(base, { owner, index: at }, eased(transition, p), positions)]);
      const next = structuredClone(data);
      splitCel(next, owner, at, p, before, middle);
      dispatch(animate(next));
      dispatch(setDesk({ inspect: undefined }));
      dispatch(seek({ owner, index: at, focused: true }));
    }}>
    <span className={`border-t-2 border-tray-edge group-hover:border-tool-active group-aria-pressed:border-tool-active ${cut ? "border-dotted" : ""}`} />
    {progress !== undefined && <span className="absolute h-5 w-0.5 bg-tool-active" style={{ left: progress * 100 + "%" }} />}
  </button>;
}
