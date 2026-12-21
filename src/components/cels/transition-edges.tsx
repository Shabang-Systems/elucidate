import { useLayoutEffect, useState } from "react";
import { motionDestination } from "../../api/cels/motion";
import { objectLink } from "../../api/cels/links";
import { selectGroups } from "../../api/groups";
import { useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import type { Item } from "../scene";
import { MotionPath } from "./motion-path";
import { emphasisKind } from "../../api/cels/author";
import { LinkTiming } from "./link-timing";
import { Edge } from "./edge";
import { MorphFields } from "./morph-fields";
import { AppearanceFields } from "./appearance-fields";
import { useCel } from "./use-cel";

const s = STRINGS.animation;

function label(item: Item) {
  const content = item.content;
  if (content?.kind === "html" || content?.kind === "svg" || content?.kind === "image") return STRINGS.media[content.kind];
  if (content?.kind === "math") return STRINGS.equation.label;
  return STRINGS.editor[content?.kind === "path" ? content.tool : content?.kind ?? "slide"];
}

export function TransitionEdges({ items, before, zoom }: { items: Map<string, Item>; before: Item[]; zoom: number }) {
  const { transition, modify } = useCel();
  const groups = useAppSelector(selectGroups);
  const { ghosts, link: route, tool } = useAppSelector(state => state.studio);
  const slides = useAppSelector(state => state.slides.slides);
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
    if (route && !link) return null;
    const from = sources.get(link?.from ?? to.id);
    if (!from || (groups.scope && !groups.inside.has(to.id))) return null;
    if (selected.length && !selected.includes(to.id) && !selected.includes(from.id)) return null;
    const text = from.content?.kind === "text" && to.content?.kind === "text";
    const html = from.content?.kind === "html" && to.content?.kind === "html" && from.content.source !== to.content.source;
    const patch = transition?.changes[to.id];
    if (!link && patch && emphasisKind(patch.timing) && Object.keys(patch).length === 1) return null;
    const target = motionDestination(from, to, to.parent ? slides[to.parent] : undefined, patch);
    const moved = Math.hypot(target.x - from.x - from.width/2, target.y - from.y - from.height/2) * zoom > 8;
    if (route && tool === "bend" && moved) return <MotionPath key={to.id} item={to} previous={from} zoom={zoom} />;
    const motion = !link && !patch?.unlinked && (ghosts || tool === "bend") && from.show !== false && to.show !== false &&
      (moved || patch?.motion) && <MotionPath key={to.id} item={to} previous={from} zoom={zoom} />;
    if (motion && ((!text && !html) || tool === "bend")) return motion;
    if (!link && ((!ghosts && !selected.includes(to.id)) || patch?.unlinked || (!patch && (from.show === false) === (to.show === false)))) return null;
    const morph = link ?? objectLink(from, to);
    const end = { x: to.x - 12/zoom, y: to.y - 12/zoom };
    const rect = ink.get(from.id);
    const start = { x: from.x, y: from.y };
    if (rect && from.id !== to.id) {
      const right = end.x * zoom + x > rect.left + rect.width / 2;
      start.x = ((right ? rect.right + 6 : rect.left - 6) - x) / zoom;
      start.y = (rect.top + rect.height / 2 - y) / zoom;
    }
    if (!text && !link) Object.assign(start, end);
    else if (to.content?.kind === "circle") {
      const cx = to.x + to.width/2, cy = to.y + to.height/2;
      const angle = Math.atan2(start.y - cy, start.x - cx);
      end.x = cx + Math.cos(angle) * (to.width/2 + 12/zoom);
      end.y = cy + Math.sin(angle) * (to.height/2 + 12/zoom);
    }
    const title = from.id === to.id ? (text ? s.textTransition : s.transition) : s.linkLabel(label(from), label(to));
    return <g key={to.id}>{motion}<Edge curved start={ghosts ? start : end} end={end} zoom={zoom} label={title}
      remove={() => modify((_, t) => {
        t.morphs = t.morphs.filter(m => m.to !== to.id);
        const change = t.changes[to.id];
        if (change) {
          delete change.timing;
          delete change.rotationTiming;
          delete change.emphasisTiming;
          if (route) delete change.motion;
          if (!Object.keys(change).length) delete t.changes[to.id];
        }
        if (from.id === to.id) (t.changes[to.id] ??= {}).unlinked = true;
      })}>
      <LinkTiming id={to.id} before={from} after={to} />
      {to.content && <AppearanceFields id={to.id} />}
      {(text || html || link) && <MorphFields morph={morph} update={patch => modify((_, t) => {
        const current = t.morphs.find(m => m.to === to.id);
        if (current) Object.assign(current, patch);
        else t.morphs.push({ ...morph, ...patch });
      })} />}
    </Edge></g>;
  });
}
