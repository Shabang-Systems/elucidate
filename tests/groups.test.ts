import { defaultText, defaultType } from "../src/api/style";
import { breadcrumbGrab } from "../src/api/selection";
import { expect, test } from "bun:test";
import { groupCommands, parentSelection, selectGroups } from "../src/api/groups";
import { editScene, emptyScene } from "../src/api/scene";

test("nested groups resolve hits at the entered level and keep their original positions", () => {
  const slides = { ...structuredClone(emptyScene), viewport: { scope: undefined as string | undefined } };
  const ids = ["a", "b", "c"];
  for (const [i, id] of ids.entries()) {
    editScene(slides, { type: "edit", payload: { type: "addObject", id, width: 100, height: 60,
      origin: { x: 125 * i, y: 80 }, content: { kind: "rectangle" } } });
  }
  editScene(slides, { type: "edit", payload: { type: "group", id: "inner", ids: ["a", "b"] } });
  editScene(slides, { type: "edit", payload: { type: "group", id: "outer", ids } });
  const outside = selectGroups({ slides });
  expect(outside.expand(["a", "c"])).toEqual(ids);
  expect(groupCommands(outside, ids)).toMatchObject({ group: false, ungroup: "outer" });
  slides.viewport.scope = "outer";
  const inside = selectGroups({ slides });
  expect(inside.expand(["b"])).toEqual(["a", "b"]);
  expect(groupCommands(inside, ["a", "b"]).ungroup).toBe("inner");
  editScene(slides, { type: "edit", payload: { type: "ungroup", id: "outer" } });
  expect(slides.objects.a.groups).toEqual(["inner"]);
  expect(slides.objectOrder).toEqual(ids);
  expect(ids.map(id => slides.objects[id].x)).toEqual([0, 125, 250]);
});

test("group handles scale around the opposite anchor and mirror through it", () => {
  const scene = structuredClone(emptyScene);
  scene.objectOrder = ["a", "b", "c"];
  for (const [i, id] of scene.objectOrder.entries()) {
    scene.objects[id] = { x: i * 100, y: 20, width: 50, height: 50, parent: null,
      groups: i < 2 ? ["outer", "inner"] : ["outer"],
      content: i ? { kind: "circle" } : { kind: "text", text: "Hello", autoSize: true } };
  }
  editScene(scene, { type: "edit", payload: { type: "resizeGroup", scale: true, id: "inner", handle: "se", delta: { x: 150, y: 50 } } });
  expect(scene.objects.a).toMatchObject({ x: 0, y: 20, width: 100, height: 100, content: { autoSize: false }, style: { typography: { size: 96 } } });
  expect(scene.objects.b).toMatchObject({ x: 200, y: 20, width: 100, height: 100 });
  expect(scene.objects.c).toMatchObject({ x: 200, width: 50 });
  editScene(scene, { type: "edit", payload: { type: "resizeGroup", scale: true, id: "inner", handle: "e", delta: { x: -600, y: 0 } } });
  expect(scene.objects.a).toMatchObject({ x: -100, y: 20, style: { typography: { mirror: [true, false] } } });
  expect(scene.objects.b.x).toBe(-300);
});

test("a selection turns around its common center and keeps individual angles", () => {
  const scene = structuredClone(emptyScene);
  const ids = scene.objectOrder = ["a", "b"];
  for (const [i, id] of ids.entries()) {
    scene.objects[id] = { x: i * 300, y: 0, width: 100, height: 100, parent: null,
      rotation: i * 45, content: { kind: "circle" } };
  }
  editScene(scene, { type: "edit", payload: { type: "transformSelection", ids, field: "rotation", value: 90 } });
  expect(scene.objects.a.x).toBeCloseTo(150);
  expect(scene.objects.b.x).toBeCloseTo(150);
  expect(scene.objects.a.y).toBe(-150);
  expect(scene.objects.b.y).toBe(150);
  expect(scene.objects.b.rotation).toBe(135);
  editScene(scene, { type: "edit", payload: { type: "transformSelection", ids, field: "opacity", value: 0.45 } });
  expect(ids.map(id => scene.objects[id].opacity)).toEqual([0.45, 0.45]);
});

test("a protruding marker leaves the dial center fixed across repeated and quarter turns", () => {
  const scene = structuredClone(emptyScene);
  const ids = scene.objectOrder = ["ring", "tick"];
  scene.objects.ring = { parent: null, groups: ["dial"], x: 200, y: 100, width: 400, height: 400, content: { kind: "circle" } };
  scene.objects.tick = { parent: null, groups: ["dial"], x: 399, y: 90, width: 2, height: 40, content: { kind: "rectangle" } };
  for (const value of [-145, 71, 74]) {
    editScene(scene, { type: "edit", payload: { type: "transformSelection", ids, field: "rotation", value } });
    expect(scene.objects.ring).toMatchObject({ x: 200, y: 100 });
  }
  expect(scene.objects.tick.x).toBeCloseTo(399);
  expect(scene.objects.tick.y).toBeCloseTo(90);
  editScene(scene, { type: "edit", payload: { type: "transform", ids, action: "right" } });
  expect(scene.objects.ring).toMatchObject({ x: 200, y: 100 });
  expect(scene.objects.tick.x).toBeCloseTo(570);
});

test("cursor resize stretches child boxes, Shift constrains geometry, and K also scales styles", () => {
  for (const mode of ["cursor", "shift", "scale"]) {
    const scene = structuredClone(emptyScene);
    scene.objectOrder = ["label", "edge"];
    const box = { parent: null, x: 10, y: 20, width: 100, height: 50, groups: ["row"] };
    scene.objects.label = { ...box, content: { kind: "text", text: "Title" },
      style: { ...defaultText, typography: { ...defaultType, letterSpacing: 1, runs: [
        { start: 1, end: 3, letterSpacing: -.25 },
      ] } } };
    scene.objects.edge = { ...box, x: 110, content: { kind: "rectangle" },
      style: { fill: "#FFFFFF", stroke: "#0D1821", strokeWidth: 4, typography: null } };
    editScene(scene, { type: "edit", payload: {
      type: "resizeGroup", id: "row", handle: "e", delta: {x: 200, y: 0},
      scale: mode === "scale", proportional: mode === "shift",
    } });
    expect(scene.objects.edge.x).toBe(210);
    expect(scene.objects.label.width).toBe(200);
    expect(scene.objects.label.height).toBe(mode === "cursor" ? 50 : 100);
    expect(scene.objects.edge.style?.strokeWidth).toBe(mode === "scale" ? 8 : 4);
    const scale = mode === "scale" ? 2 : 1;
    expect(scene.objects.label.style?.typography).toMatchObject({
      size: 48 * scale, letterSpacing: scale, runs: [{ start: 1, end: 3, letterSpacing: -.25 * scale }],
    });
  }
});

test("Animate targets nested artwork directly and steps outward through groups and frames", () => {
  const slides = { ...structuredClone(emptyScene), viewport: { scope: "inner" } };
  for (const id of ["frame", "a", "b", "c"]) {
    editScene(slides, { type: "edit", payload: { type: "addObject", id, width: 80, height: 50,
      origin: { x: 0, y: 0 }, content: { kind: "rectangle" } } });
    if (id !== "frame") Object.assign(slides.objects[id], { frame: "frame", groups: id === "c" ? ["outer"] : ["outer", "inner"] });
  }
  const groups = selectGroups({ slides, studio: { enabled: true } });
  expect(groups.expand(["a"])).toEqual(["a"]);
  expect(parentSelection(slides, groups, ["a"])).toEqual(["a", "b"]);
  expect(parentSelection(slides, groups, ["a", "b"])).toEqual(["a", "b", "c"]);
  expect(parentSelection(slides, groups, ["a", "b", "c"])).toEqual(["frame"]);
});

test("a breadcrumb picks the nearest point on the rotated object box", () => {
  const box = { x: 20, y: 100, width: 80, height: 40 };
  expect(breadcrumbGrab(box, { x: 35, y: 90 })).toEqual({ x: 35, y: 100 });
  expect(breadcrumbGrab(box, { x: 120, y: 80 })).toEqual({ x: 100, y: 100 });
  const rotated = breadcrumbGrab({ ...box, rotation: 90 }, { x: 65, y: 60 });
  expect(rotated.x).toBeCloseTo(65);
  expect(rotated.y).toBeCloseTo(80);
});

test("Resize scales picture repeats and corners while Select only stretches their box", () => {
  const scene = structuredClone(emptyScene);
  const tile = { enabled: true, x: -2, y: 3, width: 20, height: 12, flipX: true, flipY: false };
  scene.objectOrder = ["picture"];
  scene.objects.picture = {
    parent: null, groups: ["group"], x: 0, y: 0, width: 100, height: 60,
    content: { kind: "image", src: "assets/bands.png", tile },
    style: { fill: "#00000000", stroke: "#000000", strokeWidth: 1, radius: 8 },
  };
  for (const scale of [false, true]) {
    editScene(scene, { type: "edit", payload: {
      type: "resizeGroup", scale, id: "group", handle: "e", delta: { x: scene.objects.picture.width, y: 0 },
    } });
    expect(scene.objects.picture).toMatchObject({
      width: scale ? 400 : 200, height: scale ? 120 : 60,
      content: { tile: scale ? { ...tile, x: -4, y: 6, width: 40, height: 24 } : tile },
      style: { radius: scale ? 16 : 8, strokeWidth: scale ? 2 : 1 },
    });
  }
});
