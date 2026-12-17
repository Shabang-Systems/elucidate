import { createSelector } from "@reduxjs/toolkit";
import type { Animation } from "./animation";

type Route = Pick<Animation, "start" | "ends" | "slideLinks">;

// Only pins belong in warp.lisp. Both the canvas and standalone player
// derive the same unpinned endpoints from the current outline and links.
export const routeMarkers = createSelector(
  [(order: readonly string[]) => order,
    (_: readonly string[], route?: Route) => route?.start,
    (_: readonly string[], route?: Route) => route?.ends,
    (_: readonly string[], route?: Route) => route?.slideLinks],
  (order, pinnedStart, pinnedEnds, links) => {
    const rank = new Map(order.map((id, i) => [id, i]));
    const start = pinnedStart && rank.has(pinnedStart) ? pinnedStart : order[0];
    const ends = pinnedEnds?.filter(id => rank.has(id)) ?? [];
    if (!start || ends.length) return { start, ends };

    const outgoing = new Map<string, string[]>();
    for (const { from, to } of Object.values(links ?? {})) {
      if (!rank.has(from) || !rank.has(to)) continue;
      const targets = outgoing.get(from) ?? [];
      targets.push(to);
      outgoing.set(from, targets);
    }
    if (!outgoing.size) return { start, ends: [order[order.length - 1]] };

    // Visit children before parents, skipping loopbacks on the active path.
    // A shared suffix is evaluated once even when many branches rejoin.
    const best = new Map<string, { length: number; end: string }>();
    const active = new Set<string>();
    const stack = [start];
    while (stack.length) {
      const id = stack[stack.length - 1];
      const children = outgoing.get(id) ?? [];
      if (!active.has(id) && !best.has(id)) {
        active.add(id);
        children.sort((a, b) => rank.get(b)! - rank.get(a)!);
        for (const child of children) if (!active.has(child) && !best.has(child)) stack.push(child);
        continue;
      }
      stack.pop();
      if (!active.delete(id)) continue;
      let longest = { length: 0, end: id };
      for (const child of children) {
        const path = best.get(child);
        if (path && path.length + 1 >= longest.length) longest = { length: path.length + 1, end: path.end };
      }
      best.set(id, longest);
    }
    return { start, ends: [best.get(start)!.end] };
  },
);

export function toggleMarker(route: Route, id: string, marker: "start" | "end") {
  if (marker === "start") route.start = route.start === id ? undefined : id;
  else route.ends = route.ends?.includes(id) ? route.ends.filter(key => key !== id) : [id];
}
