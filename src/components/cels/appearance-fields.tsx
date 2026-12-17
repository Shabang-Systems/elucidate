import { STRINGS } from "../../assets/strings.js";
import { useCel } from "./use-cel";

const s = STRINGS.animation;
export function AppearanceFields({ id }: { id: string }) {
  const { transition, change, link } = useCel();
  if (link) return null;
  const patch = transition?.changes[id];
  return <div className="grid grid-cols-2 gap-1.5">{(["appear","disappear"] as const).map(effect =>
      <label key={effect} className="grid grid-cols-1 gap-1 text-control-muted">{s[effect]}
        <select aria-label={s[effect]} className="control text-ink" value={patch?.[effect] ?? "fade"} onChange={e => change(id, { [effect]: e.target.value })}>
          {Object.entries(s.effects).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select>
      </label>)}</div>;
}
