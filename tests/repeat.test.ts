import { expect, test } from "bun:test";
import { radialCopies } from "../src/api/repeat";
import { defaultCircle } from "../src/api/style";
import type { Item } from "../src/components/scene";

const petal: Item = { id: "a", kind: "object", x: 0, y: 0, width: 40, height: 100,
  style: { ...defaultCircle, effect: "repeat", repeatCount: 16 }, groups: ["flower"] };

test("a repeat shares the group pivot and includes the original in the count", () => {
  const b = { ...petal, id: "b", x: 40 };
  const copies = radialCopies([petal, b, { ...b, id: "inside", frame: "b", style: undefined, groups: [] }]);
  expect(copies.get("a")).toEqual({ x: 40, y: 100, count: 16 });
  expect(copies.get("b")).toBe(copies.get("a"));
  expect(copies.get("inside")).toBe(copies.get("b"));
});

test("live previews round interpolated counts and allow a pivot outside the source", () => {
  const preview = { ...petal.style!, repeatY: 120, repeatCount: 10.6 };
  expect(radialCopies([petal], {a: preview}).get("a")).toEqual({ x: 20, y: 120, count: 11 });
  expect(radialCopies([petal], {a: defaultCircle}).size).toBe(0);
});
