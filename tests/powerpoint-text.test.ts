import { expect, test } from "bun:test";
import { placeTextBox } from "../src/api/import/text-placement";

const style = { size: 56, lineHeight: 114, align: "left", vertical: "top" } as const;
const title = { x: 110, y: 80, width: 1698, height: 138 };
const metrics = { width: 1751, height: 63.84, baseline: 51 };

test("a two-line heading keeps its authored width and aligns its first baseline", () => {
  const box = placeTextBox(title, style, metrics, "auto", 2, () => 130);
  expect(box.width).toBe(title.width);
  expect(box.y + metrics.baseline).toBe(130);
  expect(box.height).toBe(138);
});

test("extra fallback width respects alignment, wrapping and explicit box constraints", () => {
  const short = { ...title, height: 65 };
  const right = { ...style, align: "right" } as const;
  const fitted = placeTextBox(short, right, metrics, "auto", 2, () => 130);
  expect(fitted.x + fitted.width).toBeCloseTo(short.x + short.width);
  expect(fitted.width).toBeGreaterThan(metrics.width);
  expect(placeTextBox(short, style, metrics, "fixed", 2, () => 130).width).toBe(short.width);
  const centered = placeTextBox(title, { ...style, align:"center" }, metrics, "none", 2, () => 130);
  expect(centered.x + centered.width / 2).toBeCloseTo(title.x + title.width / 2);
});

test("bottom alignment includes ink extending past the line and preceding wrapped rows", () => {
  const bottom = { ...style, vertical: "bottom" } as const;
  const descent = 550 * style.size / 2048 * .95;
  for (const rows of [1, 2]) {
    const height = Math.round(rows * metrics.height) + 4;
    const box = placeTextBox(title, bottom, { ...metrics, width: rows * 1000 }, "auto", 2, () => height);
    const baseline = box.y + box.height - height + metrics.baseline + (rows - 1) * metrics.height;
    expect(baseline + descent).toBeCloseTo(title.y + title.height);
  }
});
