import { expect, test } from "bun:test";
import { emptyAnimation } from "../src/api/animation";
import { browserEdit } from "../src/api/cels/preview";
import { missingFonts } from "../src/api/media/document-fonts";
import { emptyScene, type Scene } from "../src/api/scene";
import { defaultText, defaultType } from "../src/api/style";

const subset = "pdf:assets/chart.pdf#Missing";
const embedded = "font:assets/regular.fntdata,,,#Body";
const label = { x: 0, y: 0, width: 40, height: 60, parent: null,
  content: { kind: "text" as const, text: "Missing" },
  style: { ...defaultText, typography: { ...defaultType, font: "Missing", face: "boldItalic" as const,
    bulletFont: "system:missing", runs: [{ start: 1, end: 3, font: subset }, { start: 4, end: 5, font: embedded }] } } };
const animation = { ...emptyAnimation, transitions: {
  step: { duration: 1, changes: { label: { style: { typography: {
    runs: [{ start: 1, end: 3, bold: true, font: "fallback:Missing" }],
  } } } }, morphs: [], connect: [], disconnect: [] },
} };
const scene: Scene = { ...emptyScene, objects: { label }, objectOrder: ["label"], animation,
  library: { swatches: [], templates: [{ kind: "text", name: "Heading", root: "label", animation,
    objects: [["label", { ...label, style: { ...defaultText, typography: { ...defaultType, font: "Title" } } }]] }] } };
const loaded = new Map([[subset, new Set(["Subset"])], [embedded, new Set(["Bundled"])]]);

test("one choice per unavailable family, including templates, without replacing loaded subsets", () => {
  expect(missingFonts(scene, [], loaded)).toEqual([
    { name: "Missing", keys: new Set(["Missing", "system:missing", "fallback:Missing"]) },
    { name: "Title", keys: new Set(["Title"]) },
  ]);
  expect(missingFonts(scene, ["MISSING", "Title"], loaded)).toEqual([]);
  expect(missingFonts(scene, ["Missing", "Title", "Body"], new Map())).toEqual([
    { name: "Body", keys: new Set([embedded]) }, { name: "Missing", keys: new Set([subset]) },
  ]);
});

test("replacement updates only explicit font fields, preserving style, wording and timeline", () => {
  const result = browserEdit(scene, { type: "replaceFonts",
    replacements: { Missing: "Arial", "system:missing": "Arial", "fallback:Missing": "Arial", Title: "Georgia" } });
  expect(result.objects.label.style?.typography).toEqual({
    ...label.style.typography, font: "Arial", bulletFont: "Arial",
  });
  expect(result.objects.label.content).toEqual(label.content);
  const template = result.library!.templates[0];
  expect(template.objects[0][1].style?.typography?.font).toBe("Georgia");
  for (const track of [result.animation, template.animation]) {
    expect(track?.transitions.step.changes.label).toEqual({ style: { typography: {
      runs: [{ start: 1, end: 3, bold: true, font: "Arial" }],
    } } });
  }
  expect(scene.objects.label.style?.typography?.font).toBe("Missing");
});
