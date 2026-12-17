import { expect, test } from "bun:test";
import { projectFilm } from "../src/api/cels/film";
import { onionLayer } from "../src/api/cels/acetate";
import type { Item } from "../src/components/scene";

const box = { x: -440, y: 85, width: 1920, height: 1080 };

test("the sheet stays registered at the spine, skews at the tip and clears the slide", () => {
  for (const c of projectFilm(box, 0)) {
    expect(c.x).toBeCloseTo(c.source);
    expect(c.y).toBeCloseTo(box.y);
    expect(c.scale).toBeCloseTo(1);
  }
  const half = projectFilm(box, 0.5);
  expect(half[0].x).toBeCloseTo(box.x);
  expect(half.at(-1)!.x).toBeCloseTo(box.x + box.width / 2);
  expect(half.at(-1)!.y).toBeLessThan(box.y);
  expect(half[1].x - half[0].x).toBeGreaterThan(half.at(-1)!.x - half.at(-2)!.x);
  expect(half.at(-1)!.scale).toBeGreaterThan(1);
  let edge = box.x + box.width;
  for (let i = 1; i <= 100; i++) {
    const next = Math.min(box.x + box.width, Math.max(...projectFilm(box, i / 100).map(c => c.x)));
    expect(next).toBeLessThanOrEqual(edge + 0.001);
    edge = next;
  }
  expect(edge).toBeLessThanOrEqual(box.x);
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
