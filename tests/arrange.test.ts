import { expect, test } from "bun:test";
import { editScene, emptyScene, type SceneEdit } from "../src/api/scene";
import { styleChanges } from "../src/api/selection-style";

function selection() {
  const scene = structuredClone(emptyScene);
  const apply = (payload: SceneEdit) => editScene(scene, { type: "edit", payload });
  apply({ type: "addSlide", id: "s", origin: { x: 250, y: 100 } });
  for (const [id, x, width] of [["a", 10, 60], ["b", 80, 100], ["c", 440, 40]] as const) {
    apply({ type: "addObject", id, origin: { x: 250 + x, y: 200 + x }, width, height: width,
      content: id === "b" ? { kind: "text", text: "Hello" } : { kind: "circle" } });
  }
  return { scene, apply, ids: ["c", "a", "b"] };
}

test("single-object alignment uses the owning slide even when it is offset", () => {
  const { scene, apply } = selection();
  for (const [action, x, y] of [
    ["left", 0, 110], ["top", 0, 0], ["right", 1860, 0], ["bottom", 1860, 1020],
    ["centerX", 930, 1020], ["centerY", 930, 510],
  ] as const) {
    apply({ type: "arrange", ids: ["a"], action });
    expect(scene.objects.a).toMatchObject({ x, y, parent: "s" });
  }
});

test("different sizes share a centerline and equal edge gaps regardless of selection order", () => {
  const { scene, apply, ids } = selection();
  apply({ type: "arrange", ids, action: "spaceX" });
  const { a, b, c } = scene.objects;
  expect(a.x).toBe(10);
  expect(c.x).toBe(440);
  expect(b.x - a.x - a.width).toBe(c.x - b.x - b.width);
  apply({ type: "arrange", ids, action: "centerY" });
  expect(a.y + a.height / 2).toBe(b.y + b.height / 2);
  expect(b.y + b.height / 2).toBe(c.y + c.height / 2);
});

test("mixed style changes and copies retain independent styles and child membership", () => {
  const { scene, apply, ids } = selection();
  const styles = styleChanges(scene.objects, ids, { typography: { face: "bold" } });
  expect(Object.keys(styles)).toEqual(["b"]);
  apply({ type: "setStyle", styles });
  apply({ type: "setStyle", styles: styleChanges(scene.objects, ["a"], { strokeWidth: 7 }) });
  apply({ type: "setStyle", styles: styleChanges(scene.objects, ids, { stroke: "#B9314F" }) });
  expect(scene.objects.a.style?.strokeWidth).toBe(7);
  expect(scene.objects.b.style?.strokeWidth).toBe(1);
  apply({ type: "duplicate", copies: { a: "d", b: "e" }, delta: { x: 30, y: 50 }, pointer: { x: 0, y: 0 } });
  expect(scene.slides.s.children).toEqual(["a", "b", "c", "d", "e"]);
  expect(scene.objects.e.style?.typography?.face).toBe("bold");
  expect(scene.objects.d.x).toBe(40);
  apply({ type: "duplicate", copies: { e: "f" }, delta: { x: -600, y: 0 }, pointer: { x: -150, y: 280 } });
  expect(scene.objects.f.parent).toBeNull();
  expect(scene.objects.e.parent).toBe("s");
});
