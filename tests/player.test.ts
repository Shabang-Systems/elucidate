import { expect, test } from "bun:test";
import { beginning, successors } from "../src/player/sequence";
import type { Scene } from "../src/api/scene";

const deck = { order: ["a", "b", "c"], slides: { a: {}, b: {}, c: {} }, objects: {}, animation: {
  sequences: { b: [{ id: "frame", delay: 2, automatic: true }] },
  transitions: { frame: { changes: { x: { x: 12, timing: { ease: "linear", duration: 1.2 } } }, morphs: [] } },
  start: "b", ends: ["a"], slideLinks: { z: { from: "b", to: "c" }, y: { from: "b", to: "a" }, x: { from: "a", to: "b" } }
} } as unknown as Scene;

test("flags, keyframe timing and deterministic branches", () => {
  const first = beginning(deck);
  expect(first.owner).toBe("b");
  const [frame] = successors(deck, first);
  expect(frame).toMatchObject({ index: 1, delay: 2, duration: 1.2, automatic: true });
  const choices = successors(deck, frame);
  expect(choices.map(c => c.owner)).toEqual(["a", "c"]);
  expect(successors(deck, choices[0])).toEqual([]);
  expect(successors(deck, choices[1])).toEqual([]);
});
test("unwired decks play in outline order", () => {
  const plain = { ...deck, animation: undefined };
  expect(successors(plain, beginning(plain))[0].owner).toBe("b");
  expect(successors(plain, {owner:"c",index:0})).toEqual([]);
});
