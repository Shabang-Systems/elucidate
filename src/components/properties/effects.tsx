import { blends, effects, type ObjectStyle } from "../../api/style";
import type { Content } from "../../api/scene";
import type { StylePatch } from "../../api/selection-style";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { Select } from "../ui/select";

const s = STRINGS.appearance;
type Props = {
  values: ObjectStyle[];
  kinds: Content["kind"][];
  update: (patch: StylePatch, preview?: boolean) => void;
  cancel: () => void;
};

export function EffectFields({ values, kinds, update, cancel }: Props) {
  const glass = kinds.every(kind => kind === "rectangle" || kind === "frame" || kind === "circle");
  const corners = kinds.every(kind => ["rectangle", "text", "image", "html"].includes(kind));
  const { blend = "normal", effect = "none" } = values[0];
  const numbers = { radius: 0, blur: 12, depth: 18 };
  return <section className="grid grid-cols-[1fr_7rem] items-center gap-2 text-control-muted">
    <span>{s.blend}</span>
    <Select label={s.blend} options={[...blends]} value={blend} name={v => s[v]} render={v => s[v]}
      mixed={values.some(v => (v.blend ?? "normal") !== blend)}
      onPreview={blend => update({ blend }, true)} onCancel={cancel} onChange={blend => update({ blend })} />
    <span>{s.effect}</span>
    <Select label={s.effect} options={effects.filter(v => glass || v !== "glass")} value={effect}
      mixed={values.some(v => (v.effect ?? "none") !== effect)} name={v => s[v]} render={v => s[v]}
      onPreview={effect => update({ effect }, true)} onCancel={cancel} onChange={effect => update({ effect })} />
    {(["blur", "depth", "radius"] as const).map(key => {
      if (key === "radius" ? !corners : key === "depth" ? effect !== "glass" : effect === "none") return null;
      const value = values[0][key] ?? numbers[key];
      return <div key={key} className="contents">
        <span>{s[key]}</span>
        <NumberField label={s[key]} min={0} max={key === "radius" ? 10000 : 100} value={value}
          mixed={values.some(v => (v[key] ?? numbers[key]) !== value)} unit={STRINGS.properties.pixels}
          onCancel={cancel} onChange={(n, preview) => update({ [key]: n }, preview)} />
      </div>;
    })}
  </section>;
}
