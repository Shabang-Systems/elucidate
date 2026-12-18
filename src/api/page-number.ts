import { createSelector } from "@reduxjs/toolkit";
import type { Scene } from "./scene";
import { routeMarkers } from "./slide-route";

// Keep the macro in Org. Only the presentation layer expands the field.
export const pageField = "{{{page}}}";

export const pageNumbers = createSelector(
  [(deck: Scene) => deck.order, (deck: Scene) => routeMarkers(deck.order, deck.animation),
    (deck: Scene) => deck.animation?.slideLinks],
  (order, {start, ends}, links) => {
    const numbers = new Map<string, number>();
    if (!start) return numbers;
    const edges = Object.values(links ?? {});
    if (!edges.length) {
      for (const id of order.slice(order.indexOf(start))) {
        numbers.set(id, numbers.size + 1);
        if (ends.includes(id)) break;
      }
      return numbers;
    }
    const outgoing = new Map<string, string[]>();
    const known = new Set(order);
    for (const { from, to } of edges) {
      if (!known.has(to)) continue;
      const targets = outgoing.get(from) ?? [];
      targets.push(to);
      outgoing.set(from, targets);
    }
    // Map iteration follows insertion order, giving a breadth-first traversal.
    numbers.set(start, 1);
    for (const [id, number] of numbers) {
      if (ends.includes(id)) continue;
      for (const to of outgoing.get(id) ?? []) if (!numbers.has(to)) numbers.set(to, number + 1);
    }
    return numbers;
  },
);
