import { useEffect, useState } from "react";
import { Trash2, X } from "lucide-react";
import { useAppDispatch } from "../../api/store";
import { seek, setDesk } from "../../api/cels/studio";
import { removeCel } from "../../api/cels/author";
import type { Keyframe, Transition } from "../../api/animation";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { useCel } from "./use-cel";
import { MorphFields } from "./morph-fields";

const s = STRINGS.animation;
type Curve = NonNullable<Transition["curve"]>;
function CurveEditor({ curve, update }: { curve: Curve; update: (curve: Curve) => void }) {
  const [draft, setDraft] = useState<Curve>();
  const [x1, y1, x2, y2] = draft ?? curve;
  return <svg viewBox="-8 -8 236 92" className="w-full touch-none rounded-md bg-control">
    <path d={`M0 76 L${220*x1} ${76*(1-y1)} M220 0 L${220*x2} ${76*(1-y2)}`} className="stroke-control-muted" />
    <path d={`M0 76 C${220*x1} ${76*(1-y1)} ${220*x2} ${76*(1-y2)} 220 0`} fill="none" className="stroke-tool-active" strokeWidth="2" />
    {[[x1,y1],[x2,y2]].map(([x,y], i) => <circle key={i} cx={220*x} cy={76*(1-y)} r={5} className="cursor-grab fill-tray stroke-tool-active" strokeWidth="2"
      onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={e => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
        const next: Curve = [...curve];
        next[i*2] = Math.max(0, Math.min(1, point.x / 220));
        next[i*2+1] = Math.max(0, Math.min(1, 1 - point.y / 76));
        setDraft(next);
      }}
      onPointerCancel={() => setDraft(undefined)}
      onPointerUp={() => { if (draft) update(draft); setDraft(undefined); }} />)}
  </svg>;
}

export function TransitionPanel({ at }: { at: number }) {
  const { owner, frame, transition, modify } = useCel(at);
  const dispatch = useAppDispatch();
  const [draft, setDraft] = useState<{ delay?: number; duration?: number }>({});
  const close = () => dispatch(setDesk({ inspect: undefined }));
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Element && !e.target.closest("[data-timeline]")) close();
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, []);
  const update = (patch: Partial<Keyframe>) => modify(a => Object.assign(a.sequences[owner][at - 1], patch));
  const timing = (patch: Partial<Transition>) => modify((_, t) => Object.assign(t, patch));
  return <aside data-properties="" className="absolute right-0 bottom-full mb-2 grid max-h-[calc(100dvh-11rem)] w-[268px] gap-2 overflow-auto rounded-xl border border-tray-edge bg-tray p-3 text-xs shadow-tray">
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
              else timing({ duration: value, ease: value === 0 ? "cut" : !transition || transition.ease === "cut" ? "ease" : transition.ease });
            }
          }} />
      </div>)}</div>
    <select aria-label={s.ease} className="control" value={transition?.ease ?? "cut"}
      onChange={e => timing({ ease: e.target.value, duration: e.target.value === "cut" ? 0 : transition?.duration || 0.6 })}>
      {Object.entries(s.eases).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
    {transition?.ease === "bezier" && <CurveEditor curve={transition.curve ?? [0.25, 0.1, 0.25, 1]} update={curve => timing({ curve })} />}
    {transition?.morphs.map((morph, i) => <MorphFields key={i} morph={morph}
      update={patch => modify((_, t) => Object.assign(t.morphs[i], patch))}
      remove={() => modify((_, t) => t.morphs.splice(i, 1))} />)}
  </aside>;
}
