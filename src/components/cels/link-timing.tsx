import type { Item } from "../scene";
import { changedRunSpans } from "../../api/text-runs";
import { defaultText, type ObjectStyle } from "../../api/style";
import { spanOffsets } from "../../api/cels/text-steps";
import { selectGroups } from "../../api/groups";
import { useAppSelector } from "../../api/store";
import { useMemo, useState } from "react";
import type { Timing } from "../../api/animation";
import { linkTiming, setLinkTiming } from "../../api/cels/timing";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { useCel } from "./use-cel";

const s = STRINGS.animation;
type Curve = NonNullable<Timing["curve"]>;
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

export function LinkTiming({ id, routeId, emphasis, before, after }: { id: string; before?: Item; after?: Item; routeId?: string; emphasis?: boolean }) {
  const { transition, modify } = useCel(undefined, routeId);
  const groups = useAppSelector(selectGroups);
  const group = groups.unit.get(id);
  const [draft, setDraft] = useState<number>();
  const patch = transition?.changes[id];
  const paint = patch?.style as Partial<ObjectStyle> | undefined;
  const saved = useAppSelector(state => state.slides.objects[id]?.content);
  const content = (patch?.show === false ? before : after)?.content ?? saved;
  const text = content?.kind === "text" ? content.text : "";
  const [spin, setSpin] = useState(false);
  const rotation = spin && patch?.rotationTiming;
  const marker = emphasis && patch?.emphasisTiming;
  const timing = marker || rotation || linkTiming(transition, id);
  const steps = timing.textSteps;
  const options = useMemo(() => {
    if (!text || !patch || emphasis || rotation || timing.flash) return;
    let spans: { start: number; end: number }[] = [];
    if (patch.show !== undefined) spans.push({ start: 0, end: text.length });
    else if (patch.paragraphs) {
      let start = 0;
      for (const [row, line] of text.split("\n").entries()) {
        const end = start + line.length;
        if ((patch.paragraphs[row] ?? 1) !== (before?.paragraphs?.[row] ?? 1)) spans.push({ start, end });
        start = end + 1;
      }
    } else if (paint?.typography?.runs) {
      spans = changedRunSpans(before?.style ?? defaultText, paint, text.length);
    }
    if (!spans.length && !steps && !timing.runHolds) return;
    return {
      character: spanOffsets(text, "character", spans, steps),
      word: spanOffsets(text, "word", spans, steps),
    };
  }, [text, patch, emphasis, rotation, timing.flash, before, paint, steps, timing.runHolds]);
  const update = (next: Timing) => modify((data, step, key) => {
    const value = next.ease !== "cut" && !next.duration
      ? { ...next, duration: 0.6 } : next;
    if (marker) step.changes[id].emphasisTiming = value;
    else if (rotation) step.changes[id].rotationTiming = value;
    else setLinkTiming(step, id, value, data.slideLinks?.[key]?.to, group ? groups.members.get(group) : undefined);
  });
  return <>
    {!emphasis && (patch?.rotation !== undefined || patch?.rotationTiming) && <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" className="accent-tool-active" checked={!!patch.rotationTiming}
        onChange={event => {
          const separate = event.target.checked;
          setSpin(separate);
          setDraft(undefined);
          modify((_, step) => {
            if (separate) step.changes[id].rotationTiming = { ...timing, spin: true };
            else delete step.changes[id].rotationTiming;
          });
        }} />
      {s.separateRotation}
    </label>}
    {!emphasis && patch?.rotation !== undefined && !patch.rotationTiming && <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" className="accent-tool-active" checked={!!timing.spin}
        onChange={event => update({ ...timing, spin: event.target.checked })} />
      {s.fullRotation}
    </label>}
    {!emphasis && patch?.rotationTiming && <div className="grid grid-cols-2 gap-1">
      {[s.transition, s.rotation].map((label, i) =>
        <button key={label} type="button" aria-pressed={spin === !!i}
          className="control cursor-pointer aria-pressed:text-tool-active"
          onClick={() => { setDraft(undefined); setSpin(!!i); }}>{label}</button>)}
    </div>}
    <label className="grid grid-cols-[4rem_1fr] items-center gap-2">
      <span className="text-control-muted">{s.ease}</span>
      <select aria-label={s.ease} className="control cursor-pointer" value={timing.ease}
        onChange={event => {
          const ease = event.target.value;
          if (ease === "bezier") update({ ...timing, ease, curve: timing.curve ?? [0.25, 0.1, 0.25, 1] });
          else update({ ...timing, ease });
        }}>
        {Object.entries(s.eases).filter(([key]) => !routeId || key !== "cut").map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
    {!emphasis && !rotation && (patch?.show === false || timing.flash) && timing.ease !== "cut" &&
      <label className="grid grid-cols-[4rem_1fr] items-center gap-2">
        <span className="text-control-muted">{s.flash}</span>
        <select className="control" value={timing.flash ?? "none"} onChange={e => {
          const next = { ...timing };
          if (e.target.value === "none") delete next.flash;
          else next.flash = e.target.value as Timing["flash"];
          update(next);
        }}>
          {Object.entries(s.flashes).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>}
    {options && <>
      <label className="grid grid-cols-[4rem_1fr] items-center gap-2">
        <span className="text-control-muted">{s.format}</span>
        <select className="control" value={timing.runHolds ? "timed" : steps?.unit ?? ""} onChange={event => {
          const unit = event.target.value;
          if (unit !== "word" && unit !== "character") {
            const { textSteps, runHolds, ...next } = timing;
            update(next);
            return;
          }
          const offsets = options[unit];
          if (offsets.length < 3) return;
          update({ ...timing, runHolds: undefined, ease: timing.ease === "cut" ? "linear" : timing.ease,
            textSteps: { unit, offsets, interval: 1 / (offsets.length - 1), backwards: steps?.backwards } });
        }}>
          {timing.runHolds && <option value="timed">{s.timedStyles}</option>}
          <option value="">{s.together}</option>
          <option value="character" disabled={options.character.length < 3}>{s.units.character}</option>
          <option value="word" disabled={options.word.length < 3}>{s.units.word}</option>
        </select>
      </label>
      {timing.ease !== "cut" && timing.runHolds?.map(({ until }, index, holds) => {
        if (index === holds.length - 1) return null;
        const label = `${s.switchAt} ${index + 1}`;
        return <div key={index} className="grid grid-cols-[4rem_1fr] items-center gap-2">
          <span className="text-control-muted">{label}</span>
          <NumberField label={label} unit={STRINGS.properties.percent} value={100 * until}
            min={100 * (holds[index-1]?.until ?? 0)} max={100 * holds[index+1].until}
            onChange={(value, preview) => {
              const at = value / 100;
              if (preview || at <= (holds[index-1]?.until ?? 0) || at >= holds[index+1].until) return;
              update({ ...timing, runHolds: holds.map((h, i) => i === index ? { ...h, until:at } : h) });
            }} />
        </div>;
      })}
      {steps && timing.ease !== "cut" && <>
        <div className="grid grid-cols-[4rem_1fr] items-center gap-2">
          <span className="text-control-muted">{s.interval}</span>
          <NumberField label={s.interval} unit={STRINGS.properties.percent} min={0} max={100 / (steps.offsets.length - 2)} value={100 * steps.interval}
            onChange={(value, preview) => {
              if (!preview) update({ ...timing, textSteps: value > 0 ? { ...steps, interval: value / 100 } : undefined });
            }} />
        </div>
        <label className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" className="accent-tool-active" checked={!!steps.backwards}
            onChange={e => update({ ...timing, textSteps: { ...steps, backwards: e.target.checked } })} />
          {s.backwards}
        </label>
      </>}
    </>}
    {!emphasis && !rotation && !!(paint?.fill || paint?.stroke || paint?.background || paint?.typography?.runs?.some(run => run.fill || run.stroke)) && timing.ease !== "cut" && <label className="grid grid-cols-[4rem_1fr] items-center gap-2">
      <span className="text-control-muted">{s.colorSpace}</span>
      <select className="control" value={timing.rgb ? "rgb" : "oklab"}
        onChange={event => update({ ...timing, rgb: event.target.value === "rgb" })}>
        <option value="oklab">{s.oklab}</option>
        <option value="rgb">{s.rgb}</option>
      </select>
    </label>}
    {(!routeId || timing.offset !== undefined) &&
      <div className="grid grid-cols-[4rem_1fr] items-center gap-2">
        <span className="text-control-muted">{s.offset}</span>
        <NumberField label={s.offset} unit={s.seconds} min={0} max={86400} value={timing.offset ?? 0}
          onChange={(offset, preview) => { if (!preview) update({ ...timing, offset }); }} />
      </div>}
    {timing.ease !== "cut" && <div className="grid grid-cols-[4rem_1fr] items-center gap-2">
      <span className="text-control-muted">{s.duration}</span>
      <NumberField label={s.duration} unit={s.seconds} min={routeId ? 0.01 : 0} max={86400} value={draft ?? timing.duration ?? 0.6}
        onChange={(value, preview) => {
          setDraft(preview ? value : undefined);
          if (!preview) update({ ...timing, duration: value, ease: value ? timing.ease : "cut" });
        }} />
    </div>}
    {timing.ease === "smooth" && [s.smoothStart, s.smoothEnd].map((label, index) => {
      const ramp: [number, number] = [...(timing.ramp ?? [.5, .5])];
      return <div key={label} className="grid grid-cols-2 items-center gap-2">
        <span className="text-control-muted">{label}</span>
        <NumberField label={label} unit={STRINGS.properties.percent} min={0}
          max={100 * (1 - ramp[1-index])} value={100 * ramp[index]}
          onChange={(value, preview) => {
            if (preview) return;
            ramp[index] = Math.min(value / 100, 1 - ramp[1-index]);
            update({ ...timing, ramp });
          }} />
      </div>;
    })}
    {timing.ease !== "cut" && (!routeId || !!timing.cycles || timing.autoReverse) && <>
      <div className="grid grid-cols-[4rem_1fr] items-center gap-2">
        <span className="text-control-muted">{s.cycles}</span>
        <NumberField label={s.cycles} wholeSteps min={1} max={1000} value={timing.cycles ?? 1}
          onChange={(value, preview) => { if (!preview) update({ ...timing, cycles: Math.max(1, Math.round(value)) }); }} />
      </div>
      <label className="flex cursor-pointer items-center gap-2">
        <input type="checkbox" className="accent-tool-active" checked={!!timing.autoReverse}
          onChange={event => update({ ...timing, autoReverse: event.target.checked })} />
        {s.autoReverse}
      </label>
    </>}
    {timing.ease === "bezier" && <CurveEditor curve={timing.curve ?? [0.25, 0.1, 0.25, 1]}
      update={curve => update({ ...timing, curve })} />}
  </>;
}
