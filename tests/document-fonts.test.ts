import { expect, test } from "bun:test";
import { chosenFont, fontName, fontSources, fontStack, resolvedFont, setDocumentFonts } from "../src/api/media/document-fonts";
import { defaultText, defaultType } from "../src/api/style";
import { emptyAnimation } from "../src/api/animation";

const src = "assets/chart.pdf";
const label = { pdf: src, pdfPage: 2, pdfIndex: 12 };
const run = { paths: [], text: "x", transform: "", font: "Chart-Regular", legacyFont: "Arial", face: "regular" as const };
const font = "pdf:assets/chart.pdf#Chart-Regular";

test("resolve legacy labels by page and operator, prioritizing the original subset", () => {
  setDocumentFonts(new Map([[src, [new Map([[3, { ...run, family: "First" }]]), new Map([[12, { ...run, family: "Second" }]])]]]));
  try {
    expect(resolvedFont(label, "Arial")).toBe(font);
    expect(resolvedFont({ ...label, pdfPage: 1 }, "Arial")).toBe("Arial");
    expect(chosenFont(label, "Arial")).toBe("system:Arial");
    expect(fontName(font)).toBe(run.font);
    expect(fontStack(font, "Second")).toBe("Second, First, ElucidateMissing");
    expect(fontStack(font)).toBe("First, Second, ElucidateMissing");
  } finally {
    setDocumentFonts(new Map());
  }
  expect(fontStack(font)).toBe('"Chart-Regular", Arial, sans-serif');
});

test("discover font dependencies even after deleting all the source artwork", () => {
  const object = { x: 0, y: 0, width: 40, height: 60, content: { kind: "text" as const, text: "x" }, parent: null,
    style: { ...defaultText, typography: { ...defaultType, font } } };
  expect(fontSources({ object }, undefined)).toEqual([src]);
  expect(fontSources({}, { ...emptyAnimation, transitions: {
    key: { duration: 1, changes: { name: { style: object.style } }, morphs: [], connect: [], disconnect: [] },
  } })).toEqual([src]);
  expect(fontSources({}, undefined)).toEqual([]);
});
