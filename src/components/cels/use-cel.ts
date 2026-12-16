import { createNextState } from "@reduxjs/toolkit";
import { useAppSelector, useAppDispatch } from "../../api/store";
import { entrance } from "../../api/animation";
import { animate, selectAnimation, selectOwner, selectIndex } from "../../api/cels/studio";
import type { Modify, SetChange } from "../../api/cels/author";
import { mergeFields } from "../../api/cels/values";

export function useCel(at?: number) {
  const dispatch = useAppDispatch();
  const data = useAppSelector(selectAnimation);
  const owner = useAppSelector(selectOwner);
  const current = useAppSelector(selectIndex);
  const index = at ?? current;
  const frames = data.sequences[owner] ?? [];
  const frame = frames[index - 1];
  const id = frame?.id ?? owner;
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
  return { data, owner, frames, frame, index, id, transition, modify, change };
}
