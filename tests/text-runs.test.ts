import { expect, test } from "bun:test";
import { spanOffsets } from "../src/api/cels/text-steps";
import { defaultText, defaultType } from "../src/api/style";
import { changedRunSpans, replaceRuns, selectionType, textParts } from "../src/api/text-runs";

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

test("casing survives adjacent edits and keeps offsets in the underlying text", () => {
  const runs = replaceRuns([], 0, 0, 9, [
    { start: 0, end: 6, casing: "uppercase" },
    { start: 6, end: 9, casing: "small-caps" },
  ]);
  const edited = replaceRuns(runs, 6, 6, 1, [{ start: 6, end: 7, casing: "small-caps" }]);
  expect(edited).toEqual([
    { start: 0, end: 6, casing: "uppercase" },
    { start: 6, end: 10, casing: "small-caps" },
  ]);
  expect(selectionType(defaultType, edited, 6, 10).casing).toBe("small-caps");
});

test("a stagger follows edited characters across inherited and explicit ink", () => {
  const text = "One\nTwo in red\nThree";
  const before = { ...defaultText, typography: { ...defaultType, runs: [
    {start:0,end:8,fill:defaultText.fill}, {start:8,end:10,fill:"#0D182100"},
    {start:10,end:20,fill:defaultText.fill},
  ] } };
  const spans = changedRunSpans(before, {typography:{...defaultType,runs:[]}}, text.length);
  expect(spans).toEqual([{start:8,end:10}]);
  expect(spanOffsets(text,"word",spans)).toEqual([8,10]);
  expect(spanOffsets(text,"character",spans)).toEqual([8,9,10]);
});

test("a timing change skips unedited words and preserves authored limits and grapheme boundaries", () => {
  const text = "A go by 🌳 now!";
  const spans = changedRunSpans(defaultText, { typography:{ ...defaultType, runs:[
    {start:0,end:2,bold:false}, {start:2,end:3,underline:true}, {start:3,end:4,italic:true},
    {start:8,end:14,underline:true},
  ] } }, text.length);
  expect(spans).toEqual([{start:2,end:4},{start:8,end:14}]);
  expect(spanOffsets(text,"word",spans)).toEqual([2,8,11,14]);
  expect(spanOffsets(text,"character",spans)).toEqual([2,3,8,10,11,12,13,14]);
  expect(spanOffsets(text,"character",spans,{unit:"word",offsets:[8,11,14],interval:.5})).toEqual([8,10,11,12,13,14]);
});

test("explicit zero tracking stays distinct from an inherited gap across edits and stagger timing", () => {
  const type = { ...defaultType, letterSpacing: 2 };
  const runs = replaceRuns([], 0, 0, 6, [
    { start: 0, end: 2, letterSpacing: 2 },
    { start: 2, end: 4, letterSpacing: 0 },
    { start: 4, end: 6, letterSpacing: -1 },
  ]);
  expect(selectionType(type, runs, 2, 4).letterSpacing).toBe(0);
  expect(changedRunSpans({ ...defaultText, typography: type }, { typography: { ...type, runs } }, 6))
    .toEqual([{ start: 2, end: 6 }]);
});
