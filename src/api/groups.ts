import { createSelector } from "@reduxjs/toolkit";
import type { Scene } from "./scene";

export type GroupEdit = { type: "group"; id: string; ids: string[]; scope?: string }
  | { type: "ungroup"; id: string };

type State = { studio?: { enabled: boolean }; slides: Scene & { viewport: { scope?: string } } };

// Object membership runs from the outermost group to the innermost.
// A grouped frame also catches hits on its children, without moving them twice.
export const selectGroups = createSelector(
  (state: State) => state.slides.objects,
  (state: State) => state.slides.objectOrder,
  (state: State) => state.slides.viewport.scope,
  (state: State) => !!state.studio?.enabled,
  (objects, order, scope, direct) => {
    if (direct) scope = undefined;
    const members = new Map<string, string[]>();
    const unit = new Map<string, string>();
    const inside = new Set<string>();
    for (const id of order) {
      const { groups = [], frame } = objects[id];
      if (direct) {
        for (const group of groups) {
          if (!members.has(group)) members.set(group, []);
          members.get(group)!.push(id);
        }
        continue;
      }
      const depth = scope ? groups.indexOf(scope) + 1 : 0;
      if (depth || (frame && inside.has(frame))) inside.add(id);
      const inherited = frame && unit.get(frame);
      const group = inherited || groups[depth];
      if (!group) continue;
      unit.set(id, group);
      if (inherited) continue;
      if (!members.has(group)) members.set(group, []);
      members.get(group)!.push(id);
    }
    const expand = (ids: string[]) => {
      const keys = new Set(ids.map(id => unit.get(id) ?? id));
      return [...keys].flatMap(key => members.get(key) ?? [key]);
    };
    return { unit, members, inside, expand, scope, direct };
  },
);

export function groupCommands(groups: ReturnType<typeof selectGroups>, ids: string[]) {
  const units = new Set(ids.map(id => groups.unit.get(id) ?? id));
  const scope = groups.scope && ids.every(id => groups.inside.has(id)) ? groups.scope : undefined;
  const ungroup = groups.direct ? [...groups.members].find(([, members]) =>
    members.length === units.size && members.every(id => units.has(id)))?.[0]
    : units.size === 1 ? groups.unit.get(ids[0]) : undefined;
  return { group: units.size > 1, scope, ungroup };
}

// Walk outward without opening a separate editing scope or changing the playhead.
export function parentSelection(scene: Scene, groups: ReturnType<typeof selectGroups>, ids: string[]) {
  const first = scene.objects[ids[0]];
  if (!first) return [];
  const selected = new Set(ids);
  for (const group of [...first.groups ?? []].reverse()) {
    const members = groups.members.get(group);
    if (members && members.length > selected.size && ids.every(id => members.includes(id))) return members;
  }
  return first.frame && ids.every(id => scene.objects[id]?.frame === first.frame) ? [first.frame] : [];
}
