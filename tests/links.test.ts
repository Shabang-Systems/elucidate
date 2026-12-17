import { expect, test } from "bun:test";
import { objectLink, snapLink } from "../src/api/cels/links";
import type { Item } from "../src/components/scene";

const a: Item = { id: "a", kind: "object", x: 10, y: 30, width: 120, height: 40, content: { kind: "text", text: "First" } };
const b: Item = { ...a, id: "b", x: 140 };

test("link snapping respects z-order, rotation, visibility and the screen-space radius", () => {
  const hidden = { ...b, x: 135, show: false };
  const p = { x: 139, y: 48 };
  expect(snapLink([a, b, hidden], p, 12)).toBe(b);
  expect(snapLink([a, b, hidden], p, 12, "b")).toBe(a);
  expect(snapLink([a], p, 8)).toBeUndefined();
  expect(snapLink([{ ...a, rotation: 90 }], { x: 70, y: 4 }, 0)?.id).toBe("a");
  expect(snapLink([a, { ...a, id: "top" }], { x: 32, y: 35 }, 1)?.id).toBe("top");
});

test("text links move words while mixed links crossfade and shapes morph", () => {
  const circle: Item = { ...a, content: { kind: "circle" } };
  expect(objectLink(a, b)).toMatchObject({ mode: "move", unit: "word", matching: "content" });
  expect(objectLink(circle, b).mode).toBe("crossfade");
  expect(objectLink(circle, { ...circle, id: "b" }).mode).toBe("morph");
});

test("linked HTML uses shared layout motion and mixed media defaults to crossfade", () => {
  const first: Item = { ...a, content: { kind: "html", source: '<p id="title">First</p>' } };
  const second: Item = { ...b, content: { kind: "html", source: '<p id="title">Second</p>' } };
  expect(objectLink(first, second).mode).toBe("morph");
  expect(objectLink(first, b).mode).toBe("crossfade");
  expect(objectLink(first, { ...b, content: { kind: "image", src: "assets/a.png" } }).mode).toBe("crossfade");
});
