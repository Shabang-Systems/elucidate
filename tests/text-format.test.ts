import { expect, test } from "bun:test";
import { styleChanges } from "../src/api/selection-style";
import { defaultText, defaultType } from "../src/api/style";
import { clearOverrides, hasFormat, toggleFormat } from "../src/api/text-format";
import { runFont, textDecorationLine } from "../src/components/text-metrics";

test("bold and italic preserve each other across every combination", () => {
  for (const face of ["regular", "italic", "bold", "boldItalic"] as const) {
    const type = { ...defaultType, face };
    for (const format of ["bold", "italic"] as const) {
      const other = format === "bold" ? "italic" : "bold";
      const on = !hasFormat(type, format);
      const next = { ...type, ...toggleFormat(type, format, on) };
      expect(hasFormat(next, format)).toBe(on);
      expect(hasFormat(next, other)).toBe(hasFormat(type, other));
      expect(toggleFormat(next, format, !on).face).toBe(face);
    }
  }
});

test("kerning defaults on and a run can override either box setting", () => {
  expect(hasFormat(defaultType, "kerning")).toBe(true);
  const off = { ...defaultType, ...toggleFormat(defaultType, "kerning", false) };
  expect(runFont(off, {}).fontKerning).toBe("none");
  expect(runFont(off, { kerning: true }).fontKerning).toBe("normal");
  expect(runFont(defaultType, { kerning: false }).fontKerning).toBe("none");
});

test("decoration toggles are independent and both render", () => {
  const underline = { ...defaultType, ...toggleFormat(defaultType, "underline", true) };
  const both = { ...underline, ...toggleFormat(underline, "strikethrough", true) };
  expect(textDecorationLine(defaultType)).toBe("none");
  expect(textDecorationLine(underline)).toBe("underline");
  expect(textDecorationLine(both)).toBe("underline line-through");
  expect(textDecorationLine({ ...both, ...toggleFormat(both, "underline", false) })).toBe("line-through");
});

test("Carlito strikes follow the run color and keep the underline independent", () => {
  const type = { ...defaultType, font: "Carlito", underline: true, strikethrough: true };
  const both = runFont(type, {});
  const underline = runFont(type, { strikethrough: false });
  const strike = runFont(type, { underline: false });
  expect(underline.background).toContain("currentColor");
  expect(underline.background).toContain("1.0654296875em / 100% 0.0654296875em");
  expect(strike.background).toContain("0.7021484375em / 100% 0.0625em");
  expect(both.background).toBe([underline.background, strike.background].join(","));
  expect(both.textDecorationLine).toBe("none");
  expect(runFont(type, { underline: false, strikethrough: false }).background).toBeUndefined();
  expect(runFont(type, { font: "Arial" }).textDecorationLine).toBe("underline line-through");
});

test("marquee formatting applies to each face and clears only matching overrides", () => {
  const box = { parent: null, x: 0, y: 0, width: 100, height: 100 };
  const text = { ...box, content: { kind: "text" as const, text: "Hello" } };
  const typography = { ...defaultType, face: "italic" as const, runs: [
    { start: 0, end: 1, bold: true },
    { start: 2, end: 5, bold: false, italic: false, underline: true },
  ] };
  const objects = { a: text, b: { ...text, style: { ...defaultText, typography } },
    c: { ...box, content: { kind: "circle" as const } } };
  const changes = styleChanges(objects, Object.keys(objects), { typography: type => ({
    ...toggleFormat(type, "bold", true), ...clearOverrides(type, "bold"),
  }) });
  expect(changes.a.typography?.face).toBe("bold");
  expect(changes.b.typography?.face).toBe("boldItalic");
  expect(changes.b.typography?.runs).toEqual([{ start: 2, end: 5, italic: false, underline: true }]);
  expect(changes.c).toBeUndefined();
  const reset = styleChanges(objects, ["b"], { typography: { face: "regular" } });
  expect(reset.b.typography?.runs).toEqual([{ start: 2, end: 5, underline: true }]);
  expect(typography.runs[1].bold).toBe(false);
});

test("whole-box stroke edits preserve other inline paint, including explicit zero width", () => {
  const typography = { ...defaultType, runs: [
    { start: 0, end: 1, stroke: "#B9314F", strokeWidth: 0 },
    { start: 1, end: 3, strokeWidth: 3, fill: "#FFFFFF" },
  ] };
  const text = { parent: null, x: 0, y: 0, width: 200, height: 60,
    content: { kind: "text" as const, text: "abc" }, style: { ...defaultText, typography } };
  const color = styleChanges({ text }, ["text"], { stroke: "#3E7CB1" }).text;
  expect(color.strokeWidth).toBe(0);
  expect(color.typography?.runs?.[0]).toEqual({ start: 0, end: 1, strokeWidth: 0 });
  const width = styleChanges({ text }, ["text"], { strokeWidth: 0 }).text;
  expect(width.typography?.runs).toEqual([
    { start: 0, end: 1, stroke: "#B9314F" },
    { start: 1, end: 3, fill: "#FFFFFF" },
  ]);
});
