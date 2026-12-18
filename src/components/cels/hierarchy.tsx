import { ChevronRight, Eye, EyeOff } from "lucide-react";
import { groupCommands, selectGroups } from "../../api/groups";
import { useState, useEffect, useLayoutEffect } from "react";
import { groupBounds } from "../../api/pivot";
import { enterGroup, setSelection } from "../../api/slides";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import type { Item } from "../scene";
import { objectHierarchy, targetMembers } from "./visibility";
import { useVisibility } from "./use-visibility";

export function Hierarchy({ items, hovered }: { items: Map<string, Item>; hovered: string | null }) {
  const dispatch = useAppDispatch();
  const { x, y, zoom } = useAppSelector(state => state.slides.viewport);
  const { enabled, tool, visibilityTarget } = useAppSelector(state => state.studio);
  const visibility = enabled && tool === "visibility";
  const selected = useAppSelector(state => {
    const { ids } = state.slides.viewport.selection;
    return ids.length === 1 ? ids[0] : ids.length ? groupCommands(selectGroups(state), ids).ungroup : undefined;
  });
  const toggle = useVisibility();
  const [preview, setPreview] = useState<string>();
  // Let the pointer cross a frame border on its way to a child’s breadcrumb.
  const [last, setLast] = useState(hovered);
  const [inside, setInside] = useState(false);
  const crossing = last && last !== hovered && (!hovered || objectHierarchy(items, last).some(([key]) => key === hovered));
  useEffect(() => {
    if (inside || last === hovered) return;
    setPreview(undefined);
    if (!crossing) return setLast(hovered);
    const timer = setTimeout(() => setLast(hovered), 180);
    return () => clearTimeout(timer);
  }, [hovered, last, crossing, inside]);
  // Keep the leaf trail in place when Escape steps up. The next pointer
  // target takes over, even when the selection stays on an ancestor.
  useLayoutEffect(() => { setPreview(visibility ? visibilityTarget : selected); }, [selected, visibility, visibilityTarget]);
  const id = inside || crossing ? last : hovered;
  if (!id) return null;
  const path = objectHierarchy(items, id);
  const target = preview ?? (visibility ? visibilityTarget : undefined);
  const active = target && path.some(([key]) => key === target) ? target : id;
  const ids = targetMembers(items, active);
  const members = ids.map(key => items.get(key));
  const box = groupBounds(members);
  const anchor = active === id ? box : groupBounds(targetMembers(items, id).map(key => items.get(key)));
  if (!box || !anchor || !path.length || (!visibility && path.length === 1 && members[0]?.show !== false)) return null;
  const shown = members.some(item => item?.show !== false);
  const top = y + anchor.y * zoom;
  const left = Math.max(4, x + anchor.x * zoom);
  const Icon = shown ? Eye : EyeOff;
  return <>
    {(visibility || (inside && preview)) && <div className="absolute pointer-events-none border border-tool-active bg-tool-active/10"
      style={{ left: x + box.x * zoom, top: y + box.y * zoom, width: box.width * zoom, height: box.height * zoom }} />}
    <div data-hierarchy="" data-cel-control="" className="absolute flex max-w-full pb-1.5"
      style={{ left, top: Math.max(35, top - 32),
        transform: `translateX(min(0px, calc(100vw - ${left + 6}px - 100%)))` }}
      onPointerEnter={() => setInside(true)} onPointerLeave={() => { setInside(false); setPreview(undefined); }}>
      <div className="flex items-center overflow-x-auto rounded-lg border border-tray-edge bg-tray px-0.5 shadow-tray">
        {path.map(([key, label], index) => <div key={key} className="flex shrink-0 items-center">
          {index > 0 && <ChevronRight size={11} className="text-control-muted" />}
          <button type="button" data-crumb={key} aria-current={key === active ? "true" : undefined} onPointerMove={() => { if (key !== preview) setPreview(key); }}
            className={`flex cursor-pointer items-center gap-1 rounded px-1.5 h-6 text-xs font-medium ${key === active ? "text-tool-active" : "text-control-muted"}`}
            onClick={event => {
              const targets = targetMembers(items, key);
              if (visibility) toggle(targets, !targets.some(k => items.get(k)?.show !== false), event.altKey);
              else {
                if (!enabled) dispatch(enterGroup(path.slice(0, index).reverse().find(([k]) => !items.has(k))?.[0]));
                dispatch(setSelection(targets));
              }
            }}>
            {label}
          </button>
        </div>)}
        {visibility && <button type="button" className="grid size-6 shrink-0 cursor-pointer place-items-center text-tool-active"
          aria-label={shown ? STRINGS.animation.hide : STRINGS.animation.reveal}
          onClick={event => toggle(ids, !shown, event.altKey)}>
          <Icon size={13} />
        </button>}
      </div>
    </div>
  </>;
}
