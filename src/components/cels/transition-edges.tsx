import { objectLink } from "../../api/cels/links";
import { selectGroups } from "../../api/groups";
import { useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import type { Item } from "../scene";
import { Edge } from "./edge";
import { MorphFields } from "./morph-fields";
import { AppearanceFields } from "./pose-fields";
import { useCel } from "./use-cel";

const s = STRINGS.animation;

export function TransitionEdges({ items, before, zoom }: { items: Map<string, Item>; before: Item[]; zoom: number }) {
  const { transition, modify } = useCel();
  const groups = useAppSelector(selectGroups);
  const ghosts = useAppSelector(state => state.studio.ghosts);
  const sources = new Map(before.map(item => [item.id, item]));
  const links = new Map(transition?.morphs.map(m => [m.to, m]));
  return Array.from(items.values()).map(to => {
    const link = links.get(to.id);
    const from = sources.get(link?.from ?? to.id);
    if (!from || (groups.scope && !groups.inside.has(to.id))) return null;
    const text = from.content?.kind === "text" && to.content?.kind === "text";
    const patch = transition?.changes[to.id];
    if (!link && (!ghosts || !text || patch?.unlinked || !patch ||
        !Object.keys(patch).some(k => k !== "paragraphs"))) return null;
    const morph = link ?? objectLink(from, to);
    const start = { x: from.x + from.width/2, y: from.y - 6/zoom };
    const end = { x: to.x + to.width/2, y: to.y - 6/zoom };
    return <Edge key={to.id} start={start} end={end} zoom={zoom} label={text ? s.textTransition : s.transition}
      remove={() => modify((_, t) => {
        t.morphs = t.morphs.filter(m => m.to !== to.id);
        if (text && from.id === to.id) (t.changes[to.id] ??= {}).unlinked = true;
      })}>
      <label className="flex items-center justify-between gap-2 text-control-muted">{s.ease}
        <select className="control" value={transition?.ease ?? "cut"} onChange={event => modify((_, t) => {
          t.ease = event.target.value;
          t.duration = t.ease === "cut" ? 0 : t.duration || 0.6;
        })}>
          {Object.entries(s.eases).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      {text && <AppearanceFields id={to.id} />}
      <MorphFields morph={morph} update={patch => modify((_, t) => {
        const current = t.morphs.find(m => m.to === to.id);
        if (current) Object.assign(current, patch);
        else t.morphs.push({ ...morph, ...patch });
      })} />
    </Edge>;
  });
}
