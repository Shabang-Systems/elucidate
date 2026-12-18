import { defaultLayout } from "../src/api/frame";
import { expect, test } from "bun:test";
import { dragPoint, handles, marqueeIds, resizeGeometry } from "../src/api/selection";
import { editScene, emptyScene, type Scene } from "../src/api/scene";

const resizeBox = (...args: Parameters<typeof resizeGeometry>) => resizeGeometry(...args).box;
const box = { x: 20, y: 40, width: 100, height: 100 };

test("constrained movement projects the grab point and origin along the same dominant axis", () => {
  const grab = { x: 80, y: 88 };
  const horizontal = { x: -91, y: 35 };
  expect(dragPoint(box, horizontal, true)).toEqual({ x: -71, y: 40 });
  expect(dragPoint(grab, horizontal, true)).toEqual({ x: -11, y: 88 });
  expect(dragPoint(box, { x: 15, y: -80 }, true)).toEqual({ x: 20, y: -40 });
  expect(dragPoint(box, { x: 35, y: 35 }, true)).toEqual({ x: 55, y: 40 });
  expect(dragPoint(box, horizontal, false)).toEqual({ x: -71, y: 75 });
});

test("corner and side handles preserve circle proportions and the opposite anchor", () => {
  expect(handles.circle).toHaveLength(8);
  const corner = resizeBox(box, "circle", "nw", { x: -40, y: -20 });
  expect(corner).toEqual({ x: -10, y: 10, width: 130, height: 130 });
  expect(resizeBox(corner, "circle", "e", { x: 20, y: 50 }))
    .toEqual({ x: -10, y: 0, width: 150, height: 150 });
  expect(resizeBox(box, "circle", "se", { x: -200, y: -200 })).toEqual({ ...box, x: -80, y: -60 });
});

test("text handles change width while retaining the parent, local position and draft content", () => {
  expect(handles.text).toHaveLength(8);
  expect(resizeBox(box, "text", "n", { x: 0, y: -80 })).toEqual({ ...box, y: -40, height: 180 });
  const scene: Scene = structuredClone(emptyScene);
  editScene(scene, { type: "edit", payload: { type: "addSlide", origin: { x: 200, y: 400 }, id: "frame" } });
  editScene(scene, { type: "edit", payload: {
    type: "addObject", id: "text", origin: { x: 220, y: 440 },
    width: 100, height: 100, content: { kind: "text", text: "Draft" },
  } });
  editScene(scene, { type: "edit", payload: {
    type: "resizeObject", id: "text", handle: "w", delta: { x: -50, y: 70 },
  } });
  expect(scene.objects.text).toEqual({
    x: -30, y: 40, width: 150, height: 100, parent: "frame",
    content: { kind: "text", text: "Draft" },
  });
  expect(scene.slides.frame.children).toEqual(["text"]);
});

test("marquee includes intersecting shapes and text, excluding slides and empty circle corners", () => {
  const items = [
    { id: "frame", ...box },
    { id: "a", ...box, content: { kind: "circle" as const } },
    { id: "b", ...box, x: 150, content: { kind: "text" as const, text: "Caption" } },
  ];
  expect(marqueeIds(items, { x: 0, y: 0, width: 22, height: 42 })).toEqual([]);
  const ids = marqueeIds(items, { x: 75, y: 80, width: 95, height: 20 });
  expect(ids).toEqual(["a", "b"]);
  const scene: Scene = structuredClone(emptyScene);
  editScene(scene, { type: "edit", payload: { type: "addSlide", id: "frame", origin: box } });
  for (const item of items) {
    if (!item.content) continue;
    editScene(scene, { type: "edit", payload: {
      type: "addObject", id: item.id, origin: { x: item.x, y: item.y },
      width: item.width, height: item.height, content: item.content,
    } });
  }
  editScene(scene, { type: "edit", payload: { type: "moveObjects", ids, delta: { x: 50, y: 60 } } });
  expect(scene.objects.a).toMatchObject({ x: 50, y: 60, parent: "frame" });
  expect(scene.objects.b).toMatchObject({ x: 180, y: 60, parent: "frame" });
  editScene(scene, { type: "edit", payload: { type: "deleteItems", ids: ["frame"] } });
  expect(scene.order).toEqual([]);
  expect(scene.slides).toEqual({});
  expect(scene.objectOrder).toEqual([]);
  expect(scene.objects).toEqual({});
});

test("word wrapping never changes frame height, even across separate committed resizes", () => {
  const original = { ...box, width: 480, height: 144 };
  for (const handle of ["w", "e"] as const) {
    const dx = handle === "w" ? 432 : -432;
    const narrow = resizeBox(original, "text", handle, { x: dx, y: 15 });
    expect(narrow).toMatchObject({ width: 48, height: 144, y: original.y });
    expect(resizeBox(narrow, "text", handle, { x: -dx, y: -40 })).toEqual(original);
    const corner = resizeBox(narrow, "text", handle === "w" ? "sw" : "se", { x: -dx, y: 1 });
    expect(corner.height).toBe(145);
  }
});

test("explicit height changes are retained across width changes", () => {
  const taller = resizeBox(box, "text", "s", { x: 0, y: 90 });
  const narrow = resizeBox(taller, "text", "w", { x: 30, y: 0 });
  expect(resizeBox(narrow, "text", "w", { x: -30, y: 0 })).toEqual(taller);
  expect(resizeBox(box, "text", "n", { x: 0, y: 50 })).toMatchObject({ y: 90, height: 50 });
});

test("crossing one axis keeps the opposite corner fixed and changes the snapping edge", () => {
  expect(resizeGeometry(box, "rectangle", "nw", { x: 130, y: 10 })).toEqual({
    box: { x: 120, y: 50, width: 30, height: 90 }, flip: [true, false], edges: [1, -1],
  });
  expect(resizeGeometry(box, "text", "e", { x: -105, y: 0 }).box)
    .toEqual({ ...box, width: 5, x: 15 });
});

test("text size follows typing until either dimension is manually resized", () => {
  const scene = structuredClone(emptyScene);
  const id = "note";
  editScene(scene, { type: "edit", payload: { type: "addObject", id, origin: {x: 0, y: 0},
    width: 108, height: 72, content: { kind: "text", text: "", autoSize: true } } });
  editScene(scene, { type: "edit", payload: { type: "setText", id, text: "Longer text", size: [250, 72] } });
  expect(scene.objects[id].width).toBe(250);
  editScene(scene, { type: "edit", payload: { type: "resizeObject", id, handle: "e", delta: { x: -50, y: 0 } } });
  editScene(scene, { type: "edit", payload: { type: "setText", id, text: "Two\nlines", size: [108, 120] } });
  expect(scene.objects[id]).toMatchObject({ width: 200, height: 72, content: { autoSize: false } });
});

test("the release edit carries nested frame children before layout reconciliation", () => {
  const scene: Scene = structuredClone(emptyScene);
  const ids = ["outer", "inner", "text"];
  const slide = { x: 100, y: 50, width: 500, height: 400, name: null };
  scene.order = ["a", "b"];
  scene.slides.a = { ...slide, children: [...ids] };
  scene.slides.b = { ...slide, x: 700, children: [] };
  scene.objectOrder = ids;
  const content = { kind: "frame" as const, layout: defaultLayout };
  scene.objects.outer = { ...box, parent: "a", content };
  scene.objects.inner = { ...box, parent: "a", frame: "outer", content };
  scene.objects.text = { ...box, x: 45, parent: "a", frame: "inner", content: { kind: "text", text: "Hello" } };
  const origin = { x: 1150, y: 140 };
  editScene(scene, { type: "edit", payload: { type: "moveObject", id: "outer", origin, pointer: origin } });
  expect(scene.slides.a.children).toEqual([]);
  expect(scene.slides.b.children).toEqual(ids);
  expect(scene.objects.text).toMatchObject({ x: 475, y: 90, frame: "inner", parent: "b" });
  editScene(scene, { type: "edit", payload: { type: "moveObjects", ids: ["outer", "text"], delta: { x: -100, y: 20 } } });
  expect(scene.objects.inner).toMatchObject({ x: 350, y: 110 });
  expect(scene.objects.text).toMatchObject({ x: 375, y: 110 });
});
