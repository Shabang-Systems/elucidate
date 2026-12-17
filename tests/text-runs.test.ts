import { expect, test } from "bun:test";
import { defaultType } from "../src/api/style";
import { replaceRuns, selectionType, textParts } from "../src/api/text-runs";

test("inserting an unstyled emoji splits an emphasis run, deleting it rejoins the ends", () => {
  const runs = [{ start: 0, end: 5, bold: true }];
  const split = replaceRuns(runs, 2, 2, "🙂".length, []);
  expect(textParts(split, 1, 6)).toEqual([
    { start: 1, end: 2, bold: true }, { start: 2, end: 4 }, { start: 4, end: 6, bold: true },
  ]);
  expect(replaceRuns(split, 2, 4, 0, [])).toEqual(runs);
});

test("selection across an unstyled gap keeps only shared formatting", () => {
  const type = { ...defaultType, underline: true };
  const runs = [{ start: 1, end: 4, italic: true, underline: false }];
  expect(selectionType(type, runs, 1, 4).face).toBe("italic");
  expect(selectionType(type, runs, 0, 4).face).toBe("regular");
  expect(selectionType(type, runs, 0, 4).underline).toBe(false);
});

test("replacing text preserves distinct imported color and size runs", () => {
  const runs = [{ start: 0, end: 2, fill: "#B9314F" }, { start: 2, end: 4, size: 24 }];
  expect(replaceRuns(runs, 1, 3, 2, [
    { start: 1, end: 2, fill: "#B9314F" }, { start: 2, end: 3, size: 24 },
  ])).toEqual(runs);
});
