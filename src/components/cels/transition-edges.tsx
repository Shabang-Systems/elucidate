import { useLayoutEffect, useState } from "react";
import { objectLink } from "../../api/cels/links";
import { selectGroups } from "../../api/groups";
import { useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import type { Item } from "../scene";
import { MotionPath } from "./movement";
import { Edge } from "./edge";
import { MorphFields } from "./morph-fields";
import { AppearanceFields } from "./pose-fields";
import { useCel } from "./use-cel";

const s = STRINGS.animation;

function label(item: Item) {
  const content = item.content;
  return STRINGS.editor[content?.kind === "path" ? content.tool : content?.kind ?? "slide"];
}

export function TransitionEdges({ items, before, zoom }: { items: Map<string, Item>; before: Item[]; zoom: number }) {
  const { transition, modify } = useCel();
  const groups = useAppSelector(selectGroups);
  const { ghosts, tool } = useAppSelector(state => state.studio);
  const selected = useAppSelector(state => state.slides.viewport.selection.ids);
  const { x, y } = useAppSelector(state => state.slides.viewport);
  const [ink, setInk] = useState(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    // A full-width text frame can have only a few visible words at one end.
    const bounds = new Map<string, DOMRect>();
    const range = document.createRange();
    for (const node of document.querySelectorAll<HTMLElement>("[data-onion=before] div[data-object]")) {
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      if (rect.width) bounds.set(node.dataset.object!, rect);
    }
    setInk(bounds);
  }, [before, items, ghosts, x, y, zoom]);
  const sources = new Map(before.map(item => [item.id, item]));
  const links = new Map(transition?.morphs.map(m => [m.to, m]));
  return Array.from(items.values()).map(to => {
    const link = links.get(to.id);
    const from = sources.get(link?.from ?? to.id);
    if (!from || (groups.scope && !groups.inside.has(to.id))) return null;
    if (selected.length && !selected.includes(to.id) && !selected.includes(from.id)) return null;
    const text = from.content?.kind === "text" && to.content?.kind === "text";
    const patch = transition?.changes[to.id];
    if (!link && !text && !patch?.unlinked && ghosts && tool !== "motion" && from.show !== false && to.show !== false &&
        (Math.hypot(to.x - from.x + (to.width - from.width)/2, to.y - from.y + (to.height - from.height)/2) * zoom > 8)) {
      return <MotionPath key={to.id} item={to} previous={from} zoom={zoom} preview />;
    }
    if (!link && (!ghosts || !text || patch?.unlinked || !patch ||
        !Object.keys(patch).some(k => k !== "paragraphs"))) return null;
    const morph = link ?? objectLink(from, to);
    const end = { x: to.x - 12/zoom, y: to.y - 12/zoom };
    const rect = ink.get(from.id);
    const start = { x: from.x, y: from.y };
    if (rect && from.id !== to.id) {
      const right = end.x * zoom + x > rect.left + rect.width / 2;
      start.x = ((right ? rect.right + 6 : rect.left - 6) - x) / zoom;
      start.y = (rect.top + rect.height / 2 - y) / zoom;
    }
    if (to.content?.kind === "circle") {
      const cx = to.x + to.width/2, cy = to.y + to.height/2;
      const angle = Math.atan2(start.y - cy, start.x - cx);
      end.x = cx + Math.cos(angle) * (to.width/2 + 12/zoom);
      end.y = cy + Math.sin(angle) * (to.height/2 + 12/zoom);
    }
    const title = from.id === to.id ? s.textTransition : s.linkLabel(label(from), label(to));
    return <Edge key={to.id} atDestination start={ghosts ? start : end} end={end} zoom={zoom} label={title}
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
