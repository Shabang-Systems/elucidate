import { linkTiming } from "../../api/cels/timing";
import { setAppearance } from "../../api/cels/author";
import { selectGroups } from "../../api/groups";
import { useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { useCel } from "./use-cel";

const s = STRINGS.animation;
export function AppearanceFields({ id }: { id: string }) {
  const { transition, modify, link } = useCel();
  const groups = useAppSelector(selectGroups);
  const group = groups.unit.get(id);
  if (link) return null;
  const patch = transition?.changes[id];
  const cut = linkTiming(transition, id).ease === "cut";
  return <div className="grid grid-cols-2 gap-1.5">{(["appear","disappear"] as const).map(effect =>
      <label key={effect} className="grid grid-cols-1 gap-1 text-control-muted">{s[effect]}
        <select aria-label={s[effect]} className="control text-ink" value={patch?.[effect] ??
          (cut && (patch?.show === (effect === "appear") || patch?.paragraphs) ? "instant" : "fade")} onChange={e =>
          modify((_, step) => setAppearance(step, id, effect, e.target.value, group ? groups.members.get(group) : undefined))}>
          {Object.entries(s.effects).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select>
      </label>)}</div>;
}
