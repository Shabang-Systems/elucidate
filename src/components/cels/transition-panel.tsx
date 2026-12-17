import { useLayoutEffect, useRef, useState } from "react";
import { Trash2, X } from "lucide-react";
import { useAppDispatch } from "../../api/store";
import { seek, setDesk } from "../../api/cels/studio";
import { removeCel } from "../../api/cels/author";
import type { Keyframe, Transition } from "../../api/animation";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { useCel } from "./use-cel";

const s = STRINGS.animation;
export function TransitionPanel({ at }: { at: number }) {
  const { owner, frame, transition, modify } = useCel(at);
  const dispatch = useAppDispatch();
  const [draft, setDraft] = useState<{ delay?: number; duration?: number }>({});
  const close = () => dispatch(setDesk({ inspect: undefined }));
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = panel.current!;
    const timeline = element.parentElement!;
    const interval = timeline.querySelector<HTMLElement>(`[data-interval="${at}"]`)!;
    const place = () => {
      const box = interval.getBoundingClientRect();
      const left = Math.max(8, Math.min(box.left + box.width / 2 - element.offsetWidth / 2,
        innerWidth - element.offsetWidth - 8));
      element.style.left = left - timeline.getBoundingClientRect().left + "px";
    };
    place();
    timeline.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Element && !element.contains(e.target) && !e.target.closest("[data-interval]")) close();
    };
    document.addEventListener("pointerdown", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      timeline.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [at]);
  const update = (patch: Partial<Keyframe>) => modify(a => Object.assign(a.sequences[owner][at - 1], patch));
  const timing = (patch: Partial<Transition>) => modify((_, t) => Object.assign(t, patch));
  return <aside ref={panel} data-properties="" className="absolute bottom-full mb-2 max-[865px]:mb-17 grid max-h-[calc(100dvh-11rem)] w-[268px] gap-2 overflow-auto rounded-xl border border-tray-edge bg-tray p-3 text-xs shadow-tray">
    <header className="flex items-center gap-2">
      <span className="font-semibold text-tool-active">{at}</span>
      <input className="min-w-0 flex-1 font-medium outline-none" aria-label={s.name} placeholder={s.frame}
        defaultValue={frame.name} onBlur={e => { if (e.target.value !== frame.name) update({ name: e.target.value }); }}
        onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />
      <button title={s.remove} aria-label={s.remove} className="cursor-pointer text-control-muted hover:text-crimson" onClick={() => {
        modify(a => removeCel(a, owner, at));
        dispatch(seek({ owner, index: at - 1 }));
        close();
      }}><Trash2 size={14} /></button>
      <button aria-label={s.hide} className="cursor-pointer" onClick={close}><X size={15} /></button>
    </header>
    <div className="grid grid-cols-2 rounded-lg bg-control p-0.5">
      {[false, true].map(auto => <button className="h-6 cursor-pointer rounded-md aria-pressed:bg-tray aria-pressed:text-tool-active aria-pressed:shadow-tray"
        key={String(auto)} aria-pressed={frame.automatic === auto} onClick={() => update({ automatic: auto })}>{auto ? s.automatic : s.click}</button>)}
    </div>
    <div className="grid grid-cols-2 gap-2">{(["delay", "duration"] as const).map(key =>
      <div key={key} className="grid gap-1"><span className="text-control-muted">{s[key]}</span>
        <NumberField label={s[key]} unit={s.seconds} min={0} max={86400} value={draft[key] ?? (key === "delay" ? frame.delay : transition?.duration ?? 0)}
          onChange={(value, preview) => {
            setDraft(preview ? { [key]: value } : {});
            if (!preview) {
              if (key === "delay") update({ delay: value });
              else timing({ duration: value });
            }
          }} />
      </div>)}</div>
  </aside>;
}
