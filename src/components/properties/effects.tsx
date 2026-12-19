import { ColorField } from "../ui/color-field";
import { effectInk, defaultJoin, strokeJoins, blends, effects, type ObjectStyle } from "../../api/style";
import type { Content } from "../../api/scene";
import type { StylePatch } from "../../api/selection-style";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { Select } from "../ui/select";

const s = STRINGS.appearance;
type Props = {
  joins: boolean;
  values: ObjectStyle[];
  kinds: Content["kind"][];
  update: (patch: StylePatch, preview?: boolean) => void;
  cancel: () => void;
};

export function EffectFields({ joins, values, kinds, update, cancel }: Props) {
  const glass = kinds.every(kind => kind === "rectangle" || kind === "frame" || kind === "circle");
  const corners = kinds.every(kind => ["rectangle", "text", "image", "html"].includes(kind));
  const { blend = "normal", effect = "none" } = values[0];
  const join = values[0].strokeJoin ?? defaultJoin(kinds[0]);
  const mixedJoin = values.some((v, i) => (v.strokeJoin ?? defaultJoin(kinds[i])) !== join);
  const numbers = { radius: 0, blur: 12, depth: 18 };
  return <section className="grid grid-cols-[1fr_7rem] items-center gap-2 text-control-muted">
    {joins && values.some(v => v.strokeWidth > 0) && <>
      <span>{s.strokeJoin}</span>
      <Select label={s.strokeJoin} options={[...strokeJoins]} value={join} name={v => s[v]} render={v => s[v]}
        mixed={mixedJoin} onPreview={strokeJoin => update({ strokeJoin }, true)} onCancel={cancel}
        onChange={strokeJoin => update({ strokeJoin })} />
      {!mixedJoin && join === "miter" && <>
        <span>{s.miterLimit}</span>
        <NumberField label={s.miterLimit} min={1} max={10000} value={values[0].miterLimit ?? 10}
          mixed={values.some(v => (v.miterLimit ?? 10) !== (values[0].miterLimit ?? 10))}
          onCancel={cancel} onChange={(miterLimit, preview) => update({ miterLimit }, preview)} />
      </>}
    </>}
    <span>{s.blend}</span>
    <Select label={s.blend} options={[...blends]} value={blend} name={v => s[v]} render={v => s[v]}
      mixed={values.some(v => (v.blend ?? "normal") !== blend)}
      onPreview={blend => update({ blend }, true)} onCancel={cancel} onChange={blend => update({ blend })} />
    <span>{s.effect}</span>
    <Select label={s.effect} options={effects.filter(v => glass || v !== "glass")} value={effect}
      mixed={values.some(v => (v.effect ?? "none") !== effect)} name={v => s[v]} render={v => s[v]}
      onPreview={effect => update({ effect }, true)} onCancel={cancel} onChange={effect => update({ effect })} />
    {(effect === "shadow" || effect === "glow") && <>
      <span>{s.effectColor}</span>
      <ColorField label={s.effectColor} value={effectInk(values[0])} colors={Array.from(new Set(values.map(effectInk)))}
        mixed={values.some(v => effectInk(v) !== effectInk(values[0]))} onCancel={cancel}
        onChange={(effectColor, preview) => update({ effectColor }, preview)} />
    </>}
    {effect === "shadow" && (["shadowX", "shadowY"] as const).map(key => {
      const offsets = values.map(v => v[key] ?? (key === "shadowX" ? 0 : (v.blur ?? 12) / 2));
      return <div key={key} className="contents">
        <span>{s[key]}</span>
        <NumberField label={s[key]} min={-100000} max={100000} value={offsets[0]}
          mixed={offsets.some(n => n !== offsets[0])} unit={STRINGS.properties.pixels}
          onCancel={cancel} onChange={(n, preview) => update({ [key]: n }, preview)} />
      </div>;
    })}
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
