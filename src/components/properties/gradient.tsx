import type { Gradient } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";
import { ColorField } from "../ui/color-field";
import { Select } from "../ui/select";

const s = STRINGS.gradient;
const options: Gradient["kind"][] = ["none", "horizontal", "vertical", "diagonal", "radial"];
type Props = {
  value?: Gradient;
  colors: string[];
  cancel: () => void;
  change: (gradient: Gradient, live?: boolean) => void;
};

export function GradientField({ value, colors, cancel, change }: Props) {
  const kind = value?.kind ?? "none";
  const color = value?.color ?? "#A0EEC0";
  return <div className="col-span-full grid grid-cols-[1fr_7rem] items-center gap-2">
    <span className="text-control-muted">{s.title}</span>
    <Select label={s.title} options={options} value={kind} name={k => s[k]} render={k => s[k]}
      onPreview={k => change({ kind: k, color }, true)} onCancel={cancel} onChange={k => change({ kind: k, color })} />
    {kind !== "none" && <>
      <span className="text-control-muted">{s.end}</span>
      <ColorField label={s.end} value={color} colors={colors} onCancel={cancel}
        onChange={(next, live) => change({ kind, color: next }, live)} />
    </>}
  </div>;
}
