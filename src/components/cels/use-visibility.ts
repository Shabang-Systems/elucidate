import { createNextState } from "@reduxjs/toolkit";
import { animate, position, selectAnimation } from "../../api/cels/studio";
import { showAt, showGroupAt, showThroughout } from "../../api/cels/author";
import { groupCommands, selectGroups } from "../../api/groups";
import { store, useAppDispatch } from "../../api/store";

export function useVisibility() {
  const dispatch = useAppDispatch();
  return (ids: string[], visible: boolean, introduce = false) => {
    const state = store.getState();
    const { studio, slides } = state;
    if (studio.link) return;
    const data = selectAnimation(state);
    const selection = new Set(ids);
    const bySlide = new Map<string, string[]>();
    for (const id of selection) {
      const item = slides.objects[id];
      if (!item?.parent || (studio.enabled && item.parent !== studio.slide)) continue;
      // A frame masks its children, so never overwrite their individual tracks.
      if (item.frame && selection.has(item.frame)) continue;
      if (studio.enabled && !visible && !introduce && item.show === false) continue;
      if (!bySlide.has(item.parent)) bySlide.set(item.parent, []);
      bySlide.get(item.parent)!.push(id);
    }
    const group = ids.length > 1 && groupCommands(selectGroups(state), ids).ungroup;
    const next = createNextState(data, draft => {
      for (const [slide, targets] of bySlide) {
        const index = position(studio, slide);
        if (!studio.enabled) showThroughout(draft, slide, targets, visible);
        else if (group && !introduce) showGroupAt(draft, slide, index, targets, visible);
        else showAt(draft, slide, index, targets, visible, introduce);
      }
    });
    if (next !== data) dispatch(animate(next));
  };
}
