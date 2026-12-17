import { expect, test } from "bun:test";
import { onionLayer, projectFilm } from "../src/api/cels/acetate";
import type { Item } from "../src/components/scene";

const box = { x: -440, y: 85, width: 1920, height: 1080 };

test("acetate starts registered, remains hinged and reverses direction symmetrically", () => {
  for (const c of projectFilm(box, 0, 1)) {
    expect(c.x).toBeCloseTo(c.source);
    expect(c.y).toBe(box.y);
    expect(c.scale).toBe(1);
  }
  const a = projectFilm(box, 1, 1), b = projectFilm(box, 1, -1);
  expect(a[0].x).toBe(box.x);
  expect(b[0].x).toBe(box.x + box.width);
  for (let i = 1; i < a.length; i++) {
    expect(a[i].x + b[i].x).toBeCloseTo(2 * box.x + box.width);
    expect(a[i].x).toBeGreaterThan(a[i - 1].x);
    expect(a[i].scale).toBeGreaterThan(a[i - 1].scale);
  }
});

test("onion skin only includes changed, visible marks on the focused slide", () => {
  const object: Item = { ...box, id: "a", kind: "object", parent: "s", content: { kind: "circle" } };
  const items = [object, { ...object, id:"b", parent:"other" }, { ...object, id:"c", show:false }];
  const current = new Map([["a", structuredClone(object)]]);
  expect(onionLayer(items, current, "s")).toEqual([]);
  current.set("a", { ...object, rotation:90 });
  expect(onionLayer(items, current, "s")).toEqual([object]);
  expect(onionLayer(undefined, current, "s")).toEqual([]);
});

test("the oldest sheet never doubles a mark already on either newer sheet", () => {
  const mark: Item = { ...box, id: "a", kind: "object", parent: "s" };
  const current = new Map([["a", { ...mark, x: 120 }]]);
  const previous = new Map([["a", { ...mark, x: 60 }]]);
  expect(onionLayer([mark], current, "s", previous)).toEqual([mark]);
  for (const x of [60, 120]) {
    expect(onionLayer([{ ...mark, x }], current, "s", previous)).toEqual([]);
  }
  previous.set("a", { ...mark, show: false });
  expect(onionLayer([mark], current, "s", previous)).toEqual([mark]);
});
