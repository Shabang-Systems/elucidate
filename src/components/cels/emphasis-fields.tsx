import { setEmphasis } from "../../api/cels/author";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { useCel } from "./use-cel";

const s = STRINGS.animation;
const choices = {
  hue: { initial: 120, min: -359, max: 359, unit: STRINGS.properties.degrees, scale: 1 },
  temporaryOpacity: { initial: .5, min: 0, max: 100, unit: STRINGS.properties.percent, scale: 100 },
  blinks: { initial: 1, min: 1, max: 1000, unit: undefined, scale: 1 },
};

export function EmphasisFields({ id }: { id: string }) {
  const { transition, modify } = useCel();
  const patch = transition?.changes[id];
  const timing = patch?.timing;
  const fields = Object.keys(choices) as (keyof typeof choices)[];
  const active = fields.find(key => timing?.[key] !== undefined);
  const field = active && choices[active];
  const amount = active && timing?.[active];
  const select = (key?: keyof typeof choices, value = key && choices[key].initial) =>
    modify((_, step) => setEmphasis(step, id, key, value));
  return <div className="grid grid-cols-2 items-center gap-1.5">
    <label className="contents">
      <span className="text-control-muted">{s.emphasis}</span>
      <select className="control min-w-0" value={active ?? ""} onChange={e => select(fields.find(key => key === e.target.value))}>
        <option value="">{s.noEmphasis}</option>
        {fields.map(key => <option key={key} value={key}>{s[key]}</option>)}
      </select>
    </label>
    {active && field && amount !== undefined && <>
      <span className="text-control-muted">{s[active]}</span>
      <NumberField key={active} label={s[active]} min={field.min} max={field.max} unit={field.unit}
        wholeSteps={active === "blinks"} value={amount * field.scale}
        onChange={(n, preview) => { if (!preview) select(active, active === "blinks" ? Math.round(n) : n / field.scale); }} />
    </>}
  </div>;
}
