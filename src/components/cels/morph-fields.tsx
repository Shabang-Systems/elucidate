import { useState, type ReactNode } from "react";
import { ArrowRight, Plus, Unlink, X } from "lucide-react";
import { useAppSelector } from "../../api/store";
import type { Morph } from "../../api/animation";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";

const labels = STRINGS.animation;
type Props = { heading?: ReactNode; morph: Morph; update: (patch: Partial<Morph>) => void; remove?: () => void };

function Choice<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: Partial<Record<T, string>>; onChange: (key: T) => void;
}) {
  return <label className="grid grid-cols-[4rem_1fr] items-center gap-2">
    <span className="text-control-muted">{label}</span>
    <select className="control cursor-pointer" value={value} onChange={event => onChange(event.target.value as T)}>
      {Object.keys(options).map(key => <option key={key} value={key}>{options[key as T]}</option>)}
    </select>
  </label>;
}

export function MorphFields({ heading, morph, update, remove }: Props) {
  const text = useAppSelector(state => [morph.from, morph.to].every(id => state.slides.objects[id]?.content.kind === "text"));
  const html = useAppSelector(state => [morph.from, morph.to].every(id => state.slides.objects[id]?.content.kind === "html"));
  const mixed = useAppSelector(state => (state.slides.objects[morph.from]?.content.kind === "text") !==
    (state.slides.objects[morph.to]?.content.kind === "text"));
  const [draft, setDraft] = useState<[number, number][]>();
  const pairs = draft ?? morph.anchors ?? [];
  const matches = !html && !mixed && (morph.mode === "morph" || (text && morph.mode === "move"));
  const { draw, scale, wipe, instant } = labels.effects;
  const modes = { ...labels.modes, draw, scale, wipe, instant };
  return <div className="grid grid-cols-1 gap-2 border-t border-tray-edge pt-2">
    {heading}
    <Choice label={labels.mode} options={modes} value={morph.mode} onChange={mode => update({
      mode, matching: text ? "content" : "position", anchors: [],
      unit: mode === "typewriter" ? "character" : morph.unit,
    })} />
    {text && (matches || morph.mode === "typewriter") &&
      <Choice label={labels.unit} options={labels.units} value={morph.unit}
        onChange={unit => update({ unit, matching: unit === "custom" ? "manual" : morph.matching, anchors: [] })} />}
    {matches && <Choice label={labels.matching} value={morph.matching}
      options={text ? labels.matches : { position: labels.matches.position, manual: labels.matches.manual }}
      onChange={matching => update({ matching, anchors: [] })} />}
    {matches && morph.matching === "manual" && <>
      <div className="flex items-center justify-between" title={labels.pairHint}>
        <span className="font-medium">{labels.anchors}</span>
        <button type="button" className="control flex items-center gap-1" onClick={() => {
          const last = pairs[pairs.length - 1] ?? [-1, -1];
          update({ anchors: [...pairs, [last[0] + 1, last[1] + 1]] });
        }}><Plus size={13} />{labels.pair}</button>
      </div>
      {pairs.map((pair, i) => <div key={i} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-1">
        {pair.map((n, j) => <NumberField key={j} wholeSteps label={j ? labels.to : labels.from}
          value={n + 1} min={1} max={65536} onCancel={() => setDraft(undefined)} onChange={(value, preview) => {
            const anchors = structuredClone(pairs);
            anchors[i][j] = Math.round(value) - 1;
            setDraft(preview ? anchors : undefined);
            if (!preview) update({ anchors });
          }} />)}
        <ArrowRight size={13} className="col-start-2 row-start-1 text-control-muted" />
        <button type="button" className="control" aria-label={labels.removePair}
          onClick={() => update({ anchors: pairs.filter((_, row) => row !== i) })}><X size={13} /></button>
      </div>)}
    </>}
    {morph.from !== morph.to && <div className="flex items-center justify-between">
      <label className="flex items-center gap-1.5">
        <input type="checkbox" className="accent-tool-active" checked={!!morph.copy} onChange={e => update({ copy: e.target.checked })} />
        {labels.copy}
      </label>
      {remove && <button type="button" className="control ml-auto flex items-center gap-1" onClick={remove}>
        <Unlink size={12} />{labels.unlink}
      </button>}
    </div>}
  </div>;
}
