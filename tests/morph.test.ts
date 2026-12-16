import { expect, test } from "bun:test";
import { matchContours, contourPath } from "../src/api/morph/contour";
import { vectorContours } from "../src/api/morph/vector";
import { traceInk } from "../src/api/morph/glyph";
import { matchFragments, movingRun, segments } from "../src/api/morph/fragments";
import type { Morph } from "../src/api/animation";

const move: Morph = { mode: "move", from: "a", to: "b", matching: "content", unit: "word" };

test("inserted and removed lines and bullets follow the translating textbox", () => {
  const start = { x: 96, y: 96, width: 1728, height: 240 };
  const end = { ...start, x: 118, y: 505 };
  const word = { x: 190, y: 685, width: 120, height: 60, text: "new", opacity: 1 };
  const bullet = { ...word, x: 166, text: "•", marker: true };
  const middle = movingRun(word, end, start, 0.25);
  expect(middle).toMatchObject({ x: 184.5, y: 582.75 });
  expect(movingRun(bullet, end, start, 0.25)).toMatchObject({ x: middle.x - 24, y: middle.y });
  expect(movingRun(middle, start, end, 0.25)).toEqual(word);
});

test("Move matches repeated words once and retains independent insertions", () => {
  expect(matchFragments(["a", "b", "a"], ["a", "a", "c"], move)).toEqual([[0,0], [1,-1], [2,1], [-1,2]]);
  expect(matchFragments(["a", "b"], ["z", "x"], { ...move, matching: "position" })).toEqual([[0,0], [1,1]]);
  expect(matchFragments(["a", "a"], ["a"], { ...move, matching: "manual", anchors: [[1,0]] }))
    .toEqual([[0,-1], [1,0]]);
});

test("text morph matches surviving words before pairing replacements", () => {
  const morph: Morph = { ...move, mode: "morph" };
  expect(matchFragments(["a", "chicken"], ["a", "new", "chicken"], morph))
    .toEqual([[0, 0], [1, 2], [-1, 1]]);
  expect(matchFragments(["red", "apple"], ["green", "apple"], morph))
    .toEqual([[0, 0], [1, 1]]);
  expect(matchFragments(["a", "b"], ["a", "x", "b"], { ...morph, matching: "position" }))
    .toEqual([[0, 0], [1, 1], [-1, 2]]);
});

test("grapheme units retain combining marks, surrogate pairs and joined emoji", () => {
  expect(segments("e\u0301👩‍🎨!", "grapheme").map(token => token.segment)).toEqual(["e\u0301", "👩‍🎨", "!"]);
});

test("matching normalizes winding and cyclic offsets without flipping a square inside out", () => {
  const points = [{ x:0,y:0 }, { x:8,y:0 }, { x:8,y:8 }, { x:0,y:8 }];
  const spans = matchContours({ points, closed: true },
    { points: [points[1], points[0], points[3], points[2]], closed:true });
  expect(contourPath(spans, 0.5, true)).toBe(contourPath(spans, 0, true));
});

test("manual pins survive Bézier sampling and reverse scrubbing", () => {
  const shape = vectorContours({ kind:"object", id:"a", x:0, y:0, width:100, height:50,
    content: { kind:"path", tool:"pen", closed:false,
      nodes:[{x:0,y:0,handle:{x:0,y:1}}, {x:0.2,y:1}, {x:1,y:0}] } })[0];
  const end = { points:[{x:0,y:0},{x:90,y:10},{x:100,y:0}], closed:false };
  const spans = matchContours(shape, end, [[shape.knots[1], 1]]);
  const halfway = contourPath(spans, 0.5, false);
  expect(halfway).toContain("L55.00 30.00");
  expect(contourPath(spans, 1, false)).toEndWith("L100.00 0.00");
  expect(contourPath(spans, 0.5, false)).toBe(halfway);
});

test("glyph outlines include the counter of an O", () => {
  const alpha = new Uint8ClampedArray(36).fill(255);
  alpha[19] = 0;
  const outlines = traceInk(alpha, 3, 3, 0, 0, 1);
  expect(outlines.map(c => c.points.length)).toEqual([12, 4]);
  expect(outlines.every(c => c.closed)).toBe(true);
});
