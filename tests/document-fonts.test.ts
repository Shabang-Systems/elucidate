import { portableFont, renderedFont } from "../src/api/media/font-family";
import { displayGlyphs, glyphSpans } from "../src/api/media/pdf-glyphs";
import { expect, test } from "bun:test";
import { chosenFont, fontName, fontSources, fontStack, pdfFontReference, resolvedFont, setDocumentFonts } from "../src/api/media/document-fonts";
import { defaultText, defaultType } from "../src/api/style";
import { runFont } from "../src/components/text-metrics";
import { emptyAnimation } from "../src/api/animation";
import { revealRuns } from "../src/api/cels/text-steps";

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
    const type = { ...defaultType, font };
    expect(runFont(type, { italic: true }).fontFamily).toBe("inherit");
    expect(runFont(type, { font: "Courier New" }).fontFamily).toBe(fontStack("Courier New"));
    expect(runFont(defaultType, { font }).fontFamily).toBe(fontStack(font));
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

test("collect fonts used only by text runs on a keyframe", () => {
  const regular = "assets/regular.fntdata", bold = "assets/bold.fntdata";
  const embedded = "font:" + regular + "," + bold + ",,#Transit";
  const style = { typography: { runs: [{ start: 0, end: 3, font }, { start: 3, end: 4, font: embedded }] } };
  const animation = { ...emptyAnimation, transitions: {
    key: { duration: 1, changes: { name: { style } }, morphs: [], connect: [], disconnect: [] },
  } };
  expect(fontSources({}, animation)).toEqual([bold, src, regular]);
});

test("edited PDF labels retain subset outlines, advances and the original baseline", () => {
  const source = { ...run, transform: "matrix(1 0 0 -1 0 0.9)", spacing: .125, wordSpacing: .25,
    paths: [{ d: "x", offset: 0, x: -.125, y: 0 }],
    alphabet: new Map([["x", { d: "x", width: .5 }], [" ", { d: "", width: .25 }], ["i", { d: "i", width: .25 }]]) };
  expect(displayGlyphs(source, "x")).toBe(source);
  expect(displayGlyphs(source, "xi x")).toEqual({ transform: source.transform,
    paths: [{ d: "x", offset: 0, x: 0, y: 0 }, { d: "i", offset: 1, x: .625, y: 0 }, { d: "x", offset: 3, x: 1.625, y: 0 }] });
  expect(displayGlyphs(source, "x?")).toBeUndefined();
  expect(displayGlyphs(source, "x\ni")).toBeUndefined();
});

test("letter fades preserve the PDF's drawing positions across an accent and a space", () => {
  const paths = [
    { d: "e", x: 0, y: 0, offset: 0 }, { d: "acute", x: .125, y: .25, offset: 0 },
    { d: "x", x: 1.75, y: 0, offset: 2 }, { d: "i", x: 3, y: 0, offset: 4 },
  ];
  const steps = { unit: "character" as const, offsets: [0, 1, 2, 4, 5], interval: .2 };
  const paints = revealRuns("é 𝑥i", defaultText, undefined, { show: true, appear: "fade" }, steps, .5);
  const spans = glyphSpans(paths, paints)!;
  expect(spans.flatMap(s => s.paths)).toEqual(paths);
  expect(spans[0].paths).toHaveLength(2);
  expect(spans[1].paint?.gradientOpacity).toBeCloseTo(.25);
  expect(spans[2].paint?.fill).toBe("transparent");
  expect(glyphSpans(paths)?.[0].paths).toBe(paths);
});

test("colour edits preserve untouched outlines and font edits switch to text layout", () => {
  const alphabet = new Map(Array.from("𝑥12", d => [d, { d, width: .5 }] as const));
  const paths = displayGlyphs({ ...run, text: "𝑥12", alphabet }, "𝑥21")!.paths;
  const mark = { start: 2, end: 3, fill: "#226699", stroke: "#000000", strokeWidth: 2 };
  const spans = glyphSpans(paths, [mark])!;
  expect(spans.map(s => [s.paths[0].d, s.paint])).toEqual([["𝑥", undefined], ["2", mark], ["1", undefined]]);
  for (const change of [{ bold: true }, { font: "Arial" }, { size: 18 }, { letterSpacing: 1 }, { underline: true }]) {
    expect(glyphSpans(paths, [{ ...mark, ...change }])).toBeUndefined();
  }
});

test("a missing family keeps its editable name while the renderer uses the bundled substitute", () => {
  const key = portableFont("Absent SemiBold");
  expect(key).toBe("fallback:Absent SemiBold");
  expect(fontName(key)).toBe("Absent SemiBold");
  expect(renderedFont(key)).toBe("Carlito");
  expect(fontStack(key)).toBe('"Carlito", Arial, sans-serif');
  expect(fontStack("Arial")).toBe('"Arial", Arial, sans-serif');
  for (const invalid of ["Switzer", "pdf:assets/a.pdf#Foo", "system:Switzer", "fallback:Arial", "é".repeat(510)]) {
    expect(portableFont(invalid)).toBe("Carlito");
  }
});

test("edited PDF labels keep adjusted advances and gaps inferred from positioning", () => {
  const alphabet = new Map(["A", "B", "C"].map(d => [d, { d, width: .5 }]));
  const source = { ...run, text: "AB C", positions: [.125, .5, 1, 1.75, 2.25], alphabet };
  expect(displayGlyphs(source, "CB C")?.paths.map(p => p.x)).toEqual([.125, .5, 1.75]);
  expect(displayGlyphs(source, "ACB C")?.paths.map(p => p.x)).toEqual([.125, .5, 1, 2.25]);
  expect(displayGlyphs(source, "A C")?.paths.map(p => p.x)).toEqual([.125, 1.25]);
  expect(displayGlyphs(source, "AB D")).toBeUndefined();
  alphabet.set("\u00a0", { d: "", width: .25 });
  expect(displayGlyphs(source, "AB\u00a0 C")?.paths.map(p => p.x)).toEqual([.125, .5, 2]);
});

test("PDF replacements preserve pair adjustments across punctuation and variable widths", () => {
  const alphabet = new Map(Array.from("“iW”", d => [d, { d, width: d === "W" ? 1 : .25 }] as const));
  alphabet.set(" ", { d: "", width: .25 });
  const source = { ...run, text: "“i”", alphabet, positions: [0, .25, .625, .875], wordSpacing: .25 };
  expect(displayGlyphs(source, "“W”")?.paths.map(p => p.x)).toEqual([0, .25, 1.375]);
  expect(displayGlyphs(source, "“ ”")?.paths.map(p => p.x)).toEqual([0, .75]);
  const gap = { ...source, text: "“ ”", positions: [0, .25, 1, 1.25] };
  expect(displayGlyphs(gap, "“i”")?.paths.map(p => p.x)).toEqual([0, .25, .5]);
});

test("PDF gradient ink grows with edited labels without changing the source ramp", () => {
  const alphabet = new Map([["A", { d: "A", width: .5 }]]);
  const ink = { fill: "#ff0000", gradient: { kind: "linear" as const, color: "#0000ff" },
    width: 4, height: 3, advanceScale: 2 };
  const source = { ...run, text: "AA", ink, alphabet };
  expect(displayGlyphs(source, "A")?.ink).toBe(ink);
  expect(displayGlyphs(source, "AAAA")?.ink).toEqual({ ...ink, width: 6 });
  expect(displayGlyphs({ ...source, vertical: true }, "AAAA")?.ink).toEqual({ ...ink, height: 6 });
  expect(ink.width).toBe(4);
});

test("edits to a vertical PDF column keep glyph origins and adjusted advances", () => {
  const alphabet = new Map([
    ["日", { d: "day", width: -1, origin: { x: -.5, y: -.875 } }],
    ["月", { d: "moon", width: -1, origin: { x: -.375, y: -.75 } }],
  ]);
  const source = { ...run, text: "日月", vertical: true, alphabet, positions: [0, -1.25, -2.25] };
  expect(displayGlyphs(source, "月日")?.paths).toEqual([
    { d: "moon", offset: 0, x: -.375, y: -.75 }, { d: "day", offset: 1, x: -.5, y: -2.125 },
  ]);
  expect(displayGlyphs(source, "日日月")?.paths.map(p => p.y)).toEqual([-.875, -2.125, -3]);
  expect(displayGlyphs(source, "日火")).toBeUndefined();
  expect(displayGlyphs(source, "日\n月")).toBeUndefined();
});

test("edited PDF labels count supplementary symbols once when preserving glyph positions", () => {
  const alphabet = new Map(Array.from("éΩ𝑥12", d => [d, { d, width: .5 }] as const));
  const source = { ...run, text: "éΩ𝑥12", alphabet, positions: [0, .625, 1, 2, 2.375, 3] };
  expect(displayGlyphs(source, "éΩ𝑥21")?.paths.map(p => p.x)).toEqual([0, .625, 1, 2, 2.375]);
  expect(displayGlyphs(source, "éΩ𝑥𝑥12")?.paths.map(p => p.x)).toEqual([0, .625, 1, 2, 2.5, 2.875]);
  expect(displayGlyphs(source, "éΩ12")?.paths.map(p => p.x)).toEqual([0, .625, 1, 1.375]);
  alphabet.set("\u0301", { d: "accent", width: .5 });
  expect(displayGlyphs(source, "Ω\u0301")).toBeUndefined();
});

test("PDF styles carry a portable face only when a usable subset exists", () => {
  const embedded = { ...run, family: "Subset" };
  expect(pdfFontReference(src, embedded)).toBe(font);
  expect(pdfFontReference(src, run)).toBeUndefined();
  expect(pdfFontReference("elsewhere/chart.pdf", embedded)).toBeUndefined();
  expect(pdfFontReference(src, { ...embedded, font: "字".repeat(350) })).toBeUndefined();
});

import { templatePdfFont } from "../src/api/template-text";
import { editLibrary, withTemplateFont } from "../src/api/templates";
import type { Scene } from "../src/api/scene";

test("legacy text template previews and defaults use the source subset without rewriting a system choice", () => {
  const style = { ...defaultText, typography: { ...defaultType, font: "Arial" } };
  const object = { ...label, x: 0, y: 0, width: 100, height: 40, parent: null,
    content: { kind: "text" as const, text: "Label" }, style };
  const scene: Scene = { slides: {}, order: [], objectOrder: ["a"], objects: { a: object }, alignment: undefined };
  editLibrary(scene, { type: "saveTemplate", id: "a", name: "Chart" });
  const original = scene.library!.templates[0];
  expect(templatePdfFont(original)).toBeUndefined();
  setDocumentFonts(new Map([[src, [new Map(), new Map([[12, { ...run, family: "Subset" }]])]]]));
  try {
    const pdfFont = templatePdfFont(original);
    expect(pdfFont).toBe(font);
    expect(templatePdfFont(object)).toBe(font);
    expect(withTemplateFont(original, pdfFont).objects[0][1].style?.typography?.font).toBe(font);
    expect(original.objects[0][1].style?.typography?.font).toBe("Arial");
    editLibrary(scene, { type: "setDefaultTemplate", kind: "text", name: "Chart", pdfFont });
    expect(scene.library!.templates[0].objects[0][1].style?.typography?.font).toBe(font);
    object.style.typography.font = "system:Arial";
    expect(templatePdfFont(object)).toBeUndefined();
  } finally {
    setDocumentFonts(new Map());
  }
});
