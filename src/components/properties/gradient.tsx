import { Fragment } from "react";
import { Minus, Plus } from "lucide-react";
import { gradientAngle, insertGradientStop } from "../../api/gradient";
import type { Gradient } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";
import { ColorField } from "../ui/color-field";
import { NumberField } from "../ui/number-field";
import { Select } from "../ui/select";

const s = STRINGS.gradient;
const options: Gradient["kind"][] = ["none", "horizontal", "vertical", "diagonal", "linear", "radial"];
type Props = {
  start: string;
  value?: Gradient;
  colors: string[];
  cancel: () => void;
  change: (gradient: Gradient, live?: boolean) => void;
};

export function GradientField({ start, value, colors, cancel, change }: Props) {
  const current = value ?? { kind: "none", color: "#A0EEC0" };
  const { kind, color, stops = [] } = current;
  const ellipse = current.ellipse ?? [.5, .5, .5, .5];
  const focus = current.focus ?? [0, 0];
  function changeDirection(next: Gradient["kind"], live: boolean) {
    change({ kind: next, color, ...(stops.length && { stops }),
      ...(next === "linear" && { angle: gradientAngle(current), scaled: current.scaled ?? false }) }, live);
  }
  const revise = (index: number, patch: Partial<typeof stops[number]>, live?: boolean) =>
    change({ ...current, stops: stops.map((stop, i) => i === index ? { ...stop, ...patch } : stop) }, live);
  return <div className="col-span-full grid grid-cols-[1fr_7rem] items-center gap-2">
    <span className="text-control-muted">{s.title}</span>
    <Select label={s.title} options={options} value={kind} name={k => s[k]} render={k => s[k]}
      onPreview={k => changeDirection(k, true)} onCancel={cancel} onChange={k => changeDirection(k, false)} />
    {kind === "linear" && <>
      <span className="text-control-muted">{s.angle}</span>
      <NumberField label={s.angle} unit={STRINGS.properties.degrees} min={0} max={360} value={gradientAngle(current)}
        onCancel={cancel} onChange={(angle, live) => change({ ...current, angle }, live)} />
      <label className="col-span-full flex cursor-pointer items-center gap-2">
        <input type="checkbox" className="accent-tool-active" checked={current.scaled !== false}
          onChange={event => change({ ...current, scaled: event.target.checked })} />
        {s.scaled}
      </label>
    </>}
    {kind === "radial" && [s.centerX, s.centerY, s.radiusX, s.radiusY].map((label, index) =>
      <Fragment key={label}>
        <span className="text-control-muted">{label}</span>
        <NumberField label={label} unit={STRINGS.properties.percent} min={index < 2 ? -10000 : .01}
          max={10000} value={ellipse[index] * 100} onCancel={cancel}
          onChange={(v, live) => {
            const next: NonNullable<Gradient["ellipse"]> = [...ellipse];
            next[index] = v / 100;
            change({ ...current, ellipse: next }, live);
          }} />
      </Fragment>)}
    {kind === "radial" && [s.focusX, s.focusY].map((label, index) => {
      const limit = 100 * Math.sqrt(Math.max(0, 1 - focus[1-index] ** 2));
      return <Fragment key={label}>
        <span className="text-control-muted">{label}</span>
        <NumberField label={label} unit={STRINGS.properties.percent} min={-limit} max={limit}
          value={focus[index] * 100} onCancel={cancel} onChange={(v, live) => {
            const next: NonNullable<Gradient["focus"]> = [...focus];
            next[index] = v / 100;
            change({ ...current, focus: next }, live);
          }} />
      </Fragment>;
    })}
    {kind !== "none" && <>
      {stops.map((stop, i) => <Fragment key={i}>
        <div className="flex min-w-0 items-center gap-1">
          <button aria-label={s.remove} className="cursor-pointer text-control-muted hover:text-ink"
            onClick={() => change({ ...current, stops: stops.filter((_, index) => i !== index) })}><Minus size={14}/></button>
          <NumberField label={s.position} unit={STRINGS.properties.percent} value={stop.offset * 100} onCancel={cancel}
            min={(stops[i-1]?.offset ?? 0)*100} max={(stops[i+1]?.offset ?? 1)*100}
            onChange={(v, live) => revise(i, { offset: v/100 }, live)} />
        </div>
        <ColorField label={s.stop} colors={colors} value={stop.color} onCancel={cancel}
          onChange={(next, live) => revise(i, { color: next }, live)} />
      </Fragment>)}
      <span className="flex items-center justify-between text-control-muted">{s.end}
        <button aria-label={s.add} className="cursor-pointer hover:text-ink"
          onClick={() => change({ ...current, stops: insertGradientStop(start, current) })}><Plus size={14}/></button>
      </span>
      <ColorField label={s.end} value={color} colors={colors} onCancel={cancel}
        onChange={(next, live) => change({ ...current, color: next }, live)} />
    </>}
  </div>;
}
