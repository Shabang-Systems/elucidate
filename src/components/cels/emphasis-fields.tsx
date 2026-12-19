import { Asterisk } from "lucide-react";
import { SelectableEdge } from "./edge";
import { emphasisKinds, emphasisKind, setEmphasis } from "../../api/cels/author";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { LinkTiming } from "./link-timing";
import { useCel } from "./use-cel";

const s = STRINGS.animation;
const choices = {
  hue: { initial: 120, min: -360, max: 360, unit: STRINGS.properties.degrees, scale: 1 },
  temporaryOpacity: { initial: .5, min: 0, max: 100, unit: STRINGS.properties.percent, scale: 100 },
  blinks: { initial: 1, min: 1, max: 1000, unit: undefined, scale: 1 },
};

const point = { x: 10, y: 10 };

export function EmphasisMarker({ id, zoom }: { id: string; zoom: number }) {
  const { transition, modify } = useCel();
  const patch = transition?.changes[id];
  const timing = patch?.emphasisTiming ?? patch?.timing;
  const active = emphasisKind(timing);
  if (!active || !timing) return null;
  const field = choices[active];
  const select = (key: typeof active, value = choices[key].initial) =>
    modify((_, step) => setEmphasis(step, id, key, value));
  const fields = <div className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-2">
    <label className="contents">
      <span className="text-control-muted">{s.effect}</span>
      <select className="control min-w-0" value={active} onChange={e => {
        const key = emphasisKinds.find(key => key === e.target.value);
        if (key) select(key);
      }}>
        {emphasisKinds.map(key => <option key={key} value={key}>{s[key]}</option>)}
      </select>
    </label>
    <span className="text-control-muted">{s[active]}</span>
    <NumberField key={active} label={s[active]} min={field.min} max={field.max} unit={field.unit}
      wholeSteps={active === "blinks"} value={timing[active]! * field.scale}
      onChange={(n, preview) => { if (!preview) select(active, active === "blinks" ? Math.round(n) : n / field.scale); }} />
    {active === "temporaryOpacity" &&
      <label className="col-span-2 flex cursor-pointer items-center gap-2">
        <input type="checkbox" className="accent-tool-active" checked={!!timing.absoluteOpacity}
          onChange={event => {
            const absolute = event.target.checked;
            modify((_, step) => {
              const change = step.changes[id];
              const clock = change?.emphasisTiming ?? change?.timing;
              if (!clock) return;
              if (absolute) clock.absoluteOpacity = true;
              else delete clock.absoluteOpacity;
            });
          }} />
        {s.absoluteOpacity}
      </label>}
    {(patch?.emphasisTiming || Object.keys(patch ?? {}).length > 1 || transition?.morphs.some(m => m.to === id)) &&
      <label className="col-span-2 flex cursor-pointer items-center gap-2">
        <input type="checkbox" className="accent-tool-active" checked={!!patch?.emphasisTiming}
          onChange={event => {
            const separate = event.target.checked;
            modify((_, step) => setEmphasis(step, id, active, timing[active], separate));
          }} />
        {s.separateEmphasis}
      </label>}
  </div>;
  return <SelectableEdge start={point} end={point} path="" zoom={1} transform={`scale(${1/zoom})`}
    label={s.emphasis} fields={<>{fields}<LinkTiming key={String(!!patch?.emphasisTiming)} id={id} emphasis /></>} removeLabel={s.removeEmphasis}
    remove={() => modify((_, step) => setEmphasis(step, id))}>
    <g data-emphasis={id} aria-label={s.emphasis} pointerEvents="all">
      <circle r={9} fill="transparent" />
      <Asterisk x={-9} y={-9} size={18} strokeWidth={3} pointerEvents="none" />
    </g>
  </SelectableEdge>;
}
