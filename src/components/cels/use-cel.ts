import { useMemo } from "react";
import { createNextState } from "@reduxjs/toolkit";
import { useAppSelector, useAppDispatch } from "../../api/store";
import { entrance } from "../../api/animation";
import { animate, selectAnimation, selectOwner, selectIndex } from "../../api/cels/studio";
import type { Modify, SetChange } from "../../api/cels/author";
import { mergeFields } from "../../api/cels/values";

export function useCel(at?: number, routeId?: string) {
  const dispatch = useAppDispatch();
  const data = useAppSelector(selectAnimation);
  const owner = useAppSelector(selectOwner);
  const current = useAppSelector(selectIndex);
  const { link: activeLink, endpoint } = useAppSelector(state => state.studio);
  const link = routeId ?? activeLink;
  const route = link && data.slideLinks?.[link];
  const index = at ?? (link ? endpoint ?? 1 : current);
  const frames = useMemo(() => route && link
    ? [{ id: link, name: "", automatic: route.automatic, delay: route.delay }]
    : data.sequences[owner] ?? [], [link, route, data.sequences, owner]);
  const frame = frames[index - 1];
  const id = link ?? frame?.id ?? owner;
  const transition = data.transitions[id];
  const modify: Modify = action => {
    const next = createNextState(data, draft => {
      action(draft, entrance(draft, id), id);
    });
    if (next !== data) dispatch(animate(next));
  };
  const change: SetChange = (object, patch) => modify((_, t) => {
    t.changes[object] = mergeFields(t.changes[object] ?? {}, patch);
  });
  return { data, link, owner, frames, frame, index, id, transition, modify, change };
}
