import { defaultRepeat } from "../../api/repeat";
import { shadowStyle } from "../../api/shadow";
import { limits } from "../../api/cels/handles";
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
  const corners = kinds.every(kind => ["rectangle", "text", "image", "html", "svg"].includes(kind));
  const { blend = "normal", effect = "none" } = values[0];
  const join = values[0].strokeJoin ?? defaultJoin(kinds[0]);
  const mixedJoin = values.some((v, i) => (v.strokeJoin ?? defaultJoin(kinds[i])) !== join);
  const shadows = effect === "shadow" ? values.map(shadowStyle) : [];
  const numbers = { radius: 0, blur: 12, depth: 18, oval: 0, grayscale: 0, brightness: 0, contrast: 0 };
  const images = kinds.every(kind => kind === "image");
  return <section className="property-fields">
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
    {effect === "repeat" && (["repeatCount", "repeatX", "repeatY"] as const).map(key => {
      const [min, max] = limits(key);
      const value = values[0][key] ?? defaultRepeat[key];
      const count = key === "repeatCount";
      return <div key={key} className="contents">
        <span>{s[key]}</span>
        <NumberField label={s[key]} min={min} max={max} value={value} wholeSteps={count}
          mixed={values.some(v => (v[key] ?? defaultRepeat[key]) !== value)}
          unit={count ? undefined : STRINGS.properties.percent} onCancel={cancel}
          onChange={(n, live) => update({ [key]: count ? Math.round(n) : n }, live)} />
      </div>;
    })}
    {(effect === "shadow" || effect === "glow") && <>
      <span>{s.effectColor}</span>
      <ColorField label={s.effectColor} value={effectInk(values[0])} colors={Array.from(new Set(values.map(effectInk)))}
        mixed={values.some(v => effectInk(v) !== effectInk(values[0]))} onCancel={cancel}
        onChange={(effectColor, preview) => update({ effectColor }, preview)} />
    </>}
    {shadows.length > 0 && <>
      <div className="col-span-2 property-fields">
        {([["shadowX","shadowY"], ["shadowScaleX","shadowScaleY"], ["shadowSkewX","shadowSkewY"],
          ["shadowOriginX","shadowOriginY"]] as const).map(([x,y], i) => <div className="contents" key={x}>
          <span>{s.shadowAxes[i]}</span>
          <div className="grid grid-cols-2 gap-1">
          {[x,y].map(key => {
            const [min,max] = limits(key);
            const unit = [STRINGS.properties.pixels, STRINGS.properties.percent, STRINGS.properties.degrees, STRINGS.properties.percent][i];
            return <NumberField key={key} label={s[key]} min={min} max={max} value={shadows[0][key]}
              mixed={shadows.some(v => v[key] !== shadows[0][key])} unit={unit}
              onCancel={cancel} onChange={(n, preview) => update({ [key]: n }, preview)} />;
          })}
          </div>
        </div>)}
      </div>
      <label className="property-label col-span-2 flex cursor-pointer items-center gap-2">
        <input type="checkbox" className="accent-tool-active" checked={shadows[0].shadowRotate}
          ref={el => { if (el) el.indeterminate = shadows.some(v => v.shadowRotate !== shadows[0].shadowRotate); }}
          onChange={e => update({ shadowRotate:e.target.checked })} />
        {s.shadowRotate}
      </label>
    </>}
    {(["blur", "depth", "radius", "oval", "grayscale", "brightness", "contrast"] as const).map(key => {
      const [min, max] = limits(key);
      const percent = key === "brightness" || key === "contrast" || key === "oval" || key === "grayscale";
      if ((percent && !images) || (key === "radius" && !corners) ||
          (key === "depth" && effect !== "glass") || (key === "blur" && (effect === "none" || effect === "repeat"))) return null;
      const value = values[0][key] ?? numbers[key];
      return <div key={key} className="contents">
        <span>{s[key]}</span>
        <NumberField label={s[key]} min={min} max={max} value={value}
          mixed={values.some(v => (v[key] ?? numbers[key]) !== value)} unit={percent ? STRINGS.properties.percent : STRINGS.properties.pixels}
          onCancel={cancel} onChange={(n, preview) => update({ [key]: n }, preview)} />
      </div>;
    })}
  </section>;
}
