import { expect, test } from "bun:test";
import { defaultLayout, subtree } from "../src/api/frame";
import { editScene, emptyScene, type SceneEdit } from "../src/api/scene";
import { styleChanges } from "../src/api/selection-style";
import { defaultText, transparent } from "../src/api/style";

test("duplicate and delete follow nested frames, box color only affects text", () => {
  const scene = structuredClone(emptyScene);
  const apply = (payload: SceneEdit) => editScene(scene, { type: "edit", payload });
  const origin = { x: 10, y: 20 };
  const ids = ["outer", "inner", "label"];
  apply({ type: "addSlide", id: "slide", origin });
  apply({ type: "setBackground", id: "slide", color: transparent });
  for (const id of ids) {
    apply({ type: "addObject", id, origin, width: 100, height: 60, content: id === "label"
      ? { kind: "text", text: "hello" } : { kind: "frame", layout: defaultLayout } });
  }
  scene.objects.inner.frame = "outer";
  scene.objects.label.frame = "inner";
  const styles = styleChanges(scene.objects, ids, { background: "#FFAAAA" });
  expect(styles).toEqual({ label: { ...defaultText, background: "#FFAAAA" } });
  apply({ type: "setStyle", styles });
  expect([...subtree(scene, ["outer"])]).toEqual(ids);
  const copies = { outer: "a", inner: "b", label: "c" };
  apply({ type: "duplicate", copies, delta: origin, pointer: origin });
  apply({ type: "deleteItems", ids: ["outer"] });
  expect(scene.slides.slide.background).toBe(transparent);
  expect(scene.slides.slide.children).toEqual(["a", "b", "c"]);
  expect(scene.objects.b.frame).toBe("a");
  expect(scene.objects.c.frame).toBe("b");
  expect(scene.objects.c.style?.background).toBe("#FFAAAA");
});

test("equal sizing only changes the direct children on the flow axis", () => {
  const scene = structuredClone(emptyScene);
  const box = { x: 0, y: 0, width: 500, height: 300, parent: null };
  const content = { kind: "frame" as const, layout: defaultLayout };
  const sizing = { width: "fixed", height: "hug", basisWidth: 140, basisHeight: 65,
    margin: [2, 3, 4, 5], weight: 4 } as const;
  scene.objects.root = { ...box, content };
  scene.objectOrder = ["root", "left", "text", "right"];
  for (const id of ["left", "text", "right"]) {
    scene.objects[id] = { ...box, content: id === "text" ? { kind: "text", text: "A" } : content,
      frame: id === "text" ? "left" : "root", sizing: { ...sizing, margin: [...sizing.margin] } };
  }
  editScene(scene, { type: "edit", payload: { type: "equalizeChildren", id: "root" } });
  for (const id of ["left", "right"]) {
    expect(scene.objects[id].sizing).toEqual({ ...sizing, width: "fill", weight: 1 });
  }
  expect(scene.objects.text.sizing).toEqual(sizing);
});
