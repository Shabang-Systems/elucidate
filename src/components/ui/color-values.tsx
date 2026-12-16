import { useRef } from "react";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "./number-field";
import { colorChannels, colorHex } from "./color";

type Props = { value: string; onChange: (color: string, preview?: boolean) => void };
const s = STRINGS.properties;
const models = ["rgb", "hsv", "hsl"] as const;

export function ColorValues({ value, onChange }: Props) {
  // Keep the original channels for a scrub so byte rounding never compounds.
  const start = useRef<number[] | null>(null);
  const hue = useRef(0);
  const channels = colorChannels(value, hue.current);
  return <div className="grid grid-cols-[2rem_repeat(3,minmax(0,1fr))] items-center gap-1.5">
    {models.map(model => <div key={model} className="contents" role="group" aria-label={s[model]}>
      <span className="text-[11px] font-medium text-control-muted">{s[model]}</span>
      {channels[model].map((n, index) => {
        const label = [s[model], s.channels[model][index]].join(" ");
        const max = model === "rgb" ? 255 : index === 0 ? 360 : 100;
        return <NumberField key={label} label={label} unit={model === "rgb" ? undefined : index === 0 ? s.degrees : s.percent}
          wholeSteps value={Math.round(n)} min={0} max={max}
          onChange={(next, preview) => {
            const original = start.current ?? channels[model];
            start.current = preview ? original : null;
            const values = original.slice();
            if (Math.round(original[index]) !== next) values[index] = next;
            if (model !== "rgb") hue.current = values[0];
            onChange(colorHex(model, values), preview);
          }} />;
      })}
    </div>)}
  </div>;
}
