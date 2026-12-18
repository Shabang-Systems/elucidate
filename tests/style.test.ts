import { colorChannels, colorHex } from "../src/components/ui/color";
import { buildAlignment } from "../src/api/alignment";
import { expect, test } from "bun:test";
import { editScene, emptyScene, type SceneEdit } from "../src/api/scene";
import { defaultCircle, defaultText, defaultType, textTracking } from "../src/api/style";
import { pageColors } from "../src/api/page-colors";

test("page colors follow ownership, include visible strokes and remove duplicates", () => {
  const scene = structuredClone(emptyScene);
  const apply = (payload: SceneEdit) => editScene(scene, { type: "edit", payload });
  const colors = (page: string | null) => pageColors(scene.objects,
    page === null ? scene.objectOrder : scene.slides[page].children, page);
  const origin = { x: 0, y: 0 };
  apply({ type: "addSlide", id: "page", origin });
  for (const id of ["one", "two"]) {
    apply({ type: "addObject", id, origin, width: 60, height: 60, content: { kind: "circle" } });
  }
  expect(colors("page")).toEqual([defaultCircle.fill]);
  const paint = { ...defaultCircle, fill: "#123abc", stroke: "#654321", strokeWidth: 1 };
  apply({ type: "setStyle", styles: { two: paint } });
  expect(colors("page")).toEqual([defaultCircle.fill, "#123ABC", "#654321"]);
  const outside = { x: -100, y: -100 };
  apply({ type: "moveObject", id: "two", origin: outside, pointer: outside });
  expect(colors("page")).toEqual([defaultCircle.fill]);
  expect(colors(null)).toEqual(["#123ABC", "#654321"]);
  apply({ type: "deleteItems", ids: ["two"] });
  expect(colors(null)).toEqual([]);
});

test("changing typography leaves the original string, manual height and alignment index alone", () => {
  const scene = structuredClone(emptyScene);
  const content = { kind: "text", text: "CamelCase" } as const;
  editScene(scene, { type: "edit", payload: {
    type: "addObject", id: "title", origin: { x: 15, y: 20 }, width: 100, height: 50, content,
  } });
  const index = scene.alignment = buildAlignment(scene);
  const before = { ...scene.objects.title };
  const style = { ...defaultText, typography: { ...defaultType, size: 100, casing: "uppercase" as const } };
  editScene(scene, { type: "edit", payload: { type: "setStyle", styles: { title: style } } });
  expect(scene.objects.title).toEqual({ ...before, style });
  expect(scene.alignment).toBe(index);
});

test("channel values round-trip without accumulating drift", () => {
  for (const hex of ["#000000", "#FFFFFF", "#777777", "#B9314F", "#3E7CB1", "#A0EEC0", "#FF00FF"]) {
    const channels = colorChannels(hex);
    for (const model of ["rgb", "hsv", "hsl"] as const) {
      expect(colorHex(model, channels[model])).toBe(hex);
    }
  }
  expect(colorChannels("#808080", 212).hsv[0]).toBe(212);
  expect(colorHex("hsv", [120, 100, 100])).toBe("#00FF00");
  expect(colorHex("hsl", [240, 100, 50])).toBe("#0000FF");
});

test("Arial defaults scale with the font while explicit tracking includes zero", () => {
  expect(textTracking({font:"Arial", size:48})).toBe(.6);
  expect(textTracking({font:"Arial", size:48, letterSpacing:0})).toBe(0);
  expect(textTracking({font:"Arial", size:48, letterSpacing:-1})).toBe(-1);
  expect(textTracking({font:"Carlito", size:48})).toBe(0);
});
