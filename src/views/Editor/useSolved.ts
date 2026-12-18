import { useMemo } from "react";
import { useAppSelector } from "../../api/store";
import { position, selectAnimation, selectIndex, selectOwner } from "../../api/cels/studio";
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
  const studio = useAppSelector((state) => state.studio);
  const objects = useAppSelector((state) => state.slides.objects);
  const slides = useAppSelector((state) => state.slides.slides);
  const resize = useAppSelector((state) => state.slides.viewport.resize);
  return useMemo(() => {
    const { enabled, widgetDraft, progress } = studio;
    if (progress !== undefined || placement?.copying || placement?.source.kind === "slide") return;
    if (!enabled && !widgetDraft && !resize && !placement?.source.id) return;
    const next = { ...objects };
    const edits: Record<string, Change> = {};
    if (widgetDraft) {
      const { id, value } = widgetDraft;
      edits[id] = value;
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
        edits[id] = { x, y };
      }
    }
    if (resize) {
      // Group transforms are already projected into the visible item list.
      const targets = resize.id
        ? [resize]
        : items
            .filter((item) => {
              const edit = resize.edit;
              return edit.type === "resizeGroup"
                ? edit.single ? item.id === edit.id : objects[item.id]?.groups?.includes(edit.id)
                : edit.type === "transformSelection" && edit.ids.includes(item.id);
            })
            .map((item) => ({ id: item.id, box: item, content: item.content }));
      for (const { id, box, content } of targets) {
        const parent = next[id]?.parent;
        if (!parent || !slides[parent] || !content) continue;
        const rect = {
          x: box.x - slides[parent].x,
          y: box.y - slides[parent].y,
          width: box.width,
          height: box.height,
          rotation: "rotation" in box ? Number(box.rotation ?? 0) : next[id].rotation,
        };
        next[id] = { ...next[id], ...rect, content };
        edits[id] = rect;
      }
    }

    // Design can show several slides at unrelated playheads. Resolve each
    // affected slide first, then its nested groups on their displayed clocks.
    const scopes = new Map<string, number>();
    if (enabled) scopes.set(owner, index);
    else if (widgetDraft?.owner) scopes.set(widgetDraft.owner, position(studio, widgetDraft.owner));
    else
      for (const id of Object.keys(edits)) {
        const obj = objects[id];
        if (!obj?.parent) continue;
        const at = position(studio, obj.parent);
        scopes.set(obj.parent, at);
        for (const group of obj.groups ?? []) {
          scopes.set(group, group === owner ? index : Math.min(at, data.sequences[group]?.length ?? 0));
        }
      }
    let solved = false;
    const widgets: ReturnType<typeof solveWidgets> = new Map();
    for (const [scope, at] of scopes) {
      const key = data.sequences[scope]?.[at - 1]?.id ?? scope;
      const step = data.transitions[key] ?? { changes: {}, connect: [], disconnect: [], morphs: [], duration: 0.6 };
      const changes = { ...step.changes, ...edits };
      const preview = { ...data, transitions: { ...data.transitions, [key]: { ...step, changes } } };
      const points = solveWidgets(preview, scope, at, next);
      if (points.size || connections(data, scope, at).length) solved = true;
      if (enabled) for (const [id, point] of points) widgets.set(id, point);
    }
    if (!solved) return;
    return {
      widgets,
      baseline: objects,
      projected: next,
      items: items.map((item) => {
        const o = next[item.id];
        if (!o || o === objects[item.id]) return item;
        const surface = o.parent ? slides[o.parent] : undefined;
        return { ...item, ...o, x: o.x + (surface?.x ?? 0), y: o.y + (surface?.y ?? 0) };
      }),
    };
  }, [studio, owner, index, items, placement, resize, data, objects, slides]);
}
