import { useMemo } from "react";
import { useAppSelector } from "../../api/store";
import { selectAnimation, selectIndex, selectOwner } from "../../api/cels/studio";
import { solveWidgets } from "../../api/cels/solve";
import { connections, type Change } from "../../api/animation";
import type { Item } from "../../components/scene";
import type { Preview } from "./useAlignment";

// Solve from the committed pose on every pointer sample. Never accumulate
// corrections from a previous drag event or commit a preview to history.
export function useSolved(items: Item[], placement: Preview | undefined) {
  const owner = useAppSelector(selectOwner),
    index = useAppSelector(selectIndex);
  const data = useAppSelector(selectAnimation);
  const { enabled, slide, widgetDraft, progress } = useAppSelector((state) => state.studio);
  const objects = useAppSelector((state) => state.slides.objects);
  const resize = useAppSelector((state) => state.slides.viewport.resize);
  return useMemo(() => {
    if (!enabled || progress !== undefined) return;
    const surface = items.find((i) => i.id === slide);
    if (!surface) return;
    const next = { ...objects };
    const key = data.sequences[owner]?.[index - 1]?.id ?? owner;
    const step = data.transitions[key] ?? { changes: {}, connect: [], disconnect: [], morphs: [], duration: 0.6 };
    const changes: Record<string, Change> = { ...step.changes };
    if (widgetDraft) {
      const { id, value } = widgetDraft;
      changes[id] = value;
      if (!value.widget && next[id]) next[id] = { ...next[id], ...value };
    }
    if (placement && !placement.resizing) {
      const dx = placement.snap.origin.x - placement.source.x,
        dy = placement.snap.origin.y - placement.source.y;
      for (const id of placement.moving) {
        if (!next[id]) continue;
        const x = next[id].x + dx,
          y = next[id].y + dy;
        next[id] = { ...next[id], x, y };
        changes[id] = { ...changes[id], x, y };
      }
    }
    if (resize?.id && next[resize.id]) {
      const { id, box, content } = resize;
      const rect = { ...box, x: box.x - surface.x, y: box.y - surface.y };
      next[id] = { ...next[id], ...rect, content };
      changes[id] = { ...changes[id], ...rect };
    }
    const preview = { ...data, transitions: { ...data.transitions, [key]: { ...step, changes } } };
    const widgets = solveWidgets(preview, owner, index, next);
    if (!widgets.size && !connections(data, owner, index).length) return;
    return {
      widgets,
      items: items.map((item) => {
        const o = next[item.id];
        if (!o || o === objects[item.id]) return item;
        return { ...item, ...o, x: o.x + surface.x, y: o.y + surface.y };
      }),
    };
  }, [enabled, slide, widgetDraft, progress, owner, index, items, placement, resize, data, objects]);
}
