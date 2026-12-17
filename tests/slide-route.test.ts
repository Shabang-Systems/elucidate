import { expect, test } from "bun:test";
import { emptyAnimation, type Animation, type SlideLink } from "../src/api/animation";
import { routeMarkers, toggleMarker } from "../src/api/slide-route";
import { beginning, successors } from "../src/player/sequence";
import { emptyScene } from "../src/api/scene";

const order = ["a", "b", "c", "d", "e"];
function routes(...pairs: string[]): Animation {
  const slideLinks: Record<string, SlideLink> = {};
  for (const pair of pairs) slideLinks[pair] = { from: pair[0], to: pair[1], automatic: false, delay: 0 };
  return { ...emptyAnimation, slideLinks };
}

test("unpinned flags follow the outline or the longest connected branch", () => {
  expect(routeMarkers([], emptyAnimation).ends).toEqual([]);
  expect(routeMarkers(["a"], emptyAnimation)).toEqual({ start: "a", ends: ["a"] });
  expect(routeMarkers(order)).toEqual({ start: "a", ends: ["e"] });
  expect(routeMarkers(order, routes("ae", "ab", "bc"))).toEqual({ start: "a", ends: ["c"] });
  expect(routeMarkers(order, routes("ac", "ab", "ce", "bd"))).toEqual({ start: "a", ends: ["d"] });
  expect(routeMarkers(order, routes("ab", "cd", "de")).ends).toEqual(["b"]);
  expect(routeMarkers(order, routes("ab", "ac", "bc", "cd", "da")).ends).toEqual(["d"]);
});

test("pinning an automatic endpoint changes only that marker, and releasing it follows new links", () => {
  let data = routes("ab", "bc");
  toggleMarker(data, "c", "end");
  data = { ...routes("ab","bc","cd"), ends: data.ends };
  expect(routeMarkers(order, data)).toEqual({ start: "a", ends: ["c"] });
  data = structuredClone(data);
  toggleMarker(data, "b", "start");
  expect(routeMarkers(order, data)).toEqual({ start: "b", ends: ["c"] });
  data = structuredClone(data);
  toggleMarker(data, "c", "end");
  expect(routeMarkers(order, data)).toEqual({ start: "b", ends: ["d"] });
  expect(routeMarkers(order, { ...data, slideLinks: routes("be").slideLinks }).ends).toEqual(["e"]);
  expect(routeMarkers(["a","c","d"], data)).toEqual({ start: "a", ends: ["a"] });
});

test("the player stops at the automatic square even when a route loops", () => {
  const slide = { x: 0, y: 0, width: 100, height: 100, children: [], name: null };
  const deck = { ...emptyScene, order: ["a","b"], slides: { a: slide, b: slide }, animation: routes("ab","ba") };
  const [second] = successors(deck, beginning(deck));
  expect(second.owner).toBe("b");
  expect(successors(deck, second)).toEqual([]);
});
