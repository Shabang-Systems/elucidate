import { officeTrackingDelta } from "../src/api/import/tracking";
import { defaultType } from "../src/api/style";
import * as textMetrics from "../src/components/text-metrics";
import { expect, spyOn, test } from "bun:test";
import { loadCarlito } from "../src/api/media/font-family";
import { officeBaseline, officeTextBox, placeTextBox } from "../src/api/import/text-placement";

const style = { size: 56, lineHeight: 114, align: "left", vertical: "top" } as const;
const title = { x: 110, y: 80, width: 1698, height: 138 };
const metrics = { width: 1751, height: 63.84, baseline: 51 };

test("a two-line heading keeps its authored width and aligns its first baseline", () => {
  const box = placeTextBox(title, style, metrics, "auto", 2, () => 130);
  expect(box.width).toBe(title.width);
  expect(box.y + metrics.baseline).toBeCloseTo(129.528);
  expect(box.height).toBe(138);
});

test("single-spaced labels compensate only fractional marker positions within the Office ascent", () => {
  const label = { ...style, size: 36, lineHeight: 120 };
  const ascent = 36 * 1950 / 2048;
  for (const [baseline, expected] of [[33, ascent], [33.25, ascent - .25], [33.890625, 36 * 1.2 * 1950 / 2500]]) {
    const probe = { width: 180, height: 43.1875, baseline };
    const area = placeTextBox(title, label, probe, "fixed", 2, () => probe.height);
    expect(area.y + baseline - title.y).toBeCloseTo(expected);
    const wrapped = placeTextBox(title, label, { ...probe, width: 2000 }, "fixed", 2, () => 86);
    expect(wrapped.y + baseline - title.y).toBeCloseTo((34 + 36 * 1.2 * 1950 / 2500) / 2);
  }
});

test("wrapped Calibri baselines follow whole-point positions across percentage spacing", () => {
  // Baselines measured from PowerPoint PDF output for eight wrapped rows.
  for (const [size, lineHeight, positions] of [
    [28, 114, [25, 56, 88, 120, 152, 184, 216, 248]],
    [11, 120, [10, 23, 37, 50, 63, 76, 89, 103]],
    [24, 138, [25, 58, 91, 124, 157, 190, 224, 257]],
  ] as const) {
    for (const point of [1, 2, 8/3]) {
      const type = { ...style, size: size * point, lineHeight };
      positions.forEach((expected, row) => expect(officeBaseline(type, point, row)).toBeCloseTo(expected * point));
    }
  }
});

test("single-line emoji labels reserve the fallback descent before rounding", () => {
  // Baseline offsets measured in points from top-aligned Calibri labels.
  const sizes = [11, 14, 18, 22, 24, 28, 32, 40, 48];
  for (const [lineHeight, offsets] of [
    [114, [9, 12, 15, 19, 21, 24, 28, 34, 41]],
    [120, [10, 13, 17, 20, 22, 26, 29, 37, 44]],
    [144, [12, 15, 19, 24, 26, 30, 35, 43, 52]],
  ] as const) {
    for (const point of [1, 2, 8/3]) {
      sizes.forEach((size, i) => {
        const type = { ...style, size: size * point, lineHeight };
        const probe = { ...metrics, width: 240, emoji: true };
        const area = placeTextBox(title, type, probe, "fixed", point, () => probe.height);
        expect(area.y + probe.baseline - title.y).toBeCloseTo(offsets[i] * point);
      });
    }
  }
  const plain = { ...metrics, width: 240 };
  const box = placeTextBox(title, style, plain, "fixed", 2, () => plain.height);
  expect(box.y + plain.baseline - title.y).toBeCloseTo(style.size * 1950 / 2048 * .95);
  const wrapped = placeTextBox(title, style, { ...metrics, emoji: true }, "fixed", 2, () => 130);
  expect(wrapped.y + metrics.baseline - title.y).toBe(50);
});

test("wrapping keeps authored percentage spacing regardless of row count and slide scale", () => {
  const natural = spyOn(textMetrics, "naturalTextSize");
  const block = spyOn(textMetrics, "measureTextHeight");
  try {
    for (const point of [1, 2, 8/3]) {
      const heading = { ...defaultType, ...style, font: "Carlito", size: 28 * point };
      const line = 31.92 * point;
      natural.mockReturnValue({ ...metrics, height: line, baseline: 25.5 * point });
      for (const rows of [2, 4, 8]) {
        block.mockReturnValue(rows * line);
        const box = { ...title, height: rows * line };
        const area = officeTextBox(box, heading, "Wrapped title", point / 12700, "fixed", "read");
        expect(heading.lineHeight).toBe(114);
        expect((area.y - title.y) / point + 25.5).toBeCloseTo(24.764);
        const restored = officeTextBox(area, heading, "Wrapped title", point / 12700, "fixed", "write");
        expect(restored.y).toBeCloseTo(title.y);
      }
    }
  } finally {
    natural.mockRestore();
    block.mockRestore();
  }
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

test("fixed line spacing scales the first ascent and preserves the last descent", () => {
  const box = { ...title, height: 600 };
  for (const lineHeight of [75, 120, 180, 240]) {
    const line = 40 * lineHeight / 100;
    const first = line * 1950 / 2500;
    const last = box.height - 40 * 550 / 2048 - 2 * line;
    for (const vertical of ["top", "middle", "bottom"] as const) {
      const area = placeTextBox(box, { ...style, size: 40, vertical, lineHeight },
        { ...metrics, height: line }, "fixed", 2, () => 3 * line, true);
      const free = box.height - 3 * line;
      const fraction = vertical === "top" ? 0 : vertical === "middle" ? .5 : 1;
      expect(area.y + metrics.baseline + free * fraction).toBeCloseTo(box.y + first + (last - first) * fraction);
    }
  }
});

test("manual breaks and wrapped rows share the same first and last Office baselines", () => {
  const box = { ...title, height: 400 };
  const size = 40, line = 72, baseline = 49;
  for (const vertical of ["top", "middle", "bottom"] as const) {
    for (const rows of [3, 5]) {
      const format = { ...style, size, vertical, lineHeight: 180 };
      const probe = { width: rows === 3 ? 300 : box.width + 100, lines: 3, height: 3 * line, baseline: 2 * line + baseline };
      const block = rows * line;
      const placed = placeTextBox(box, format, probe, "fixed", 2, () => block, true);
      const fraction = vertical === "top" ? 0 : vertical === "middle" ? .5 : 1;
      const first = box.y + line * 1950 / 2500;
      const last = box.y + box.height - size * 550 / 2048;
      expect(placed.y + baseline + fraction * (box.height - block))
        .toBeCloseTo(first * (1 - fraction) + (last - (rows - 1) * line) * fraction);
    }
  }
});

test("Office measurements wait for both italic faces on first use", async () => {
  const requested: string[] = [];
  let finish!: (faces: FontFace[]) => void;
  const pending = new Promise<FontFace[]>(resolve => { finish = resolve; });
  let ready = false;
  const loading = loadCarlito({ load: font => {
    requested.push(font);
    return font === "italic bold 16px Carlito" ? pending : Promise.resolve([]);
  } }).then(() => { ready = true; });
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(requested).toEqual(["normal 16px Carlito", "bold 16px Carlito", "italic 16px Carlito", "italic bold 16px Carlito"]);
  expect(ready).toBe(false);
  finish([]);
  await loading;
  expect(ready).toBe(true);
});

test("fallback wrapping only spends a fractional point when it moves a word within the same rows", () => {
  const box = { ...title, width: 401.25 };
  const layout = (width: number, fragments?: number[]) => {
    fragments?.push(...(width > 400 ? [401, 230] : [320, 311]));
    return 130;
  };
  const fit = (measure: typeof layout, substitute = true) =>
    placeTextBox(box, style, metrics, substitute ? "fallback" : "auto", 2, measure);
  expect(fit(layout).width).toBe(400);
  expect(fit(layout, false).width).toBe(box.width);
  expect(fit((_, rows) => layout(400, rows)).width).toBe(box.width);
  expect(fit((width, rows) => layout(width, rows) + (width <= 400 ? 64 : 0)).width).toBe(box.width);
  expect(placeTextBox(box, style, metrics, "fixed", 2, layout).width).toBe(box.width);
});

test("substitute tracking fits the Office advance grid and scales with the slide", () => {
  const widths = new Map([
    ["regular", new Map([["n",1076], [" ",463]])],
    ["bold", new Map([["n",1100]])],
    ["boldItalic", new Map([["n",1111]])],
  ] as const);
  const type = { ...defaultType, font:"Carlito", size:36, letterSpacing:-.6 };
  const scale = 2 / 12700;
  const delta = officeTrackingDelta(type, "n n", scale, widths);
  expect(3 * delta + (1076 * 2 + 463) * 36 / 2048).toBeCloseTo(19 + 8.25 + 19);
  expect(officeTrackingDelta({...type,size:72}, "n n", scale * 2, widths)).toBeCloseTo(2 * delta);
  expect(officeTrackingDelta({...type,size:64}, "n", scale, widths)).toBeCloseTo(.125);
  expect(officeTrackingDelta(type, "東京", scale, widths)).toBe(0);
  expect(officeTrackingDelta({...type,font:"Arial"}, "n", scale, widths)).toBe(0);
  const mixed = { ...type, runs: [
    { start:1, end:2, bold:true },
    { start:2, end:3, bold:true, italic:true, size:24 },
  ] };
  const mixedWidth = ((1076 + 1100) * 36 + 1111 * 24) / 2048;
  expect(mixedWidth + 3 * officeTrackingDelta(mixed, "nnn", scale, widths)).toBeCloseTo(19 + 19.25 + 13);
  const fallback = { start: 0, end: 1, font: "fallback:Missing family" };
  expect(officeTrackingDelta({ ...type, runs: [fallback] }, "n n", scale, widths)).toBeCloseTo(delta);
  expect(officeTrackingDelta({ ...type, runs: [{ ...fallback, font: "Arial" }] }, "n n", scale, widths)).toBe(0);
  const runs = [{ start:0, end:1, letterSpacing:1 }];
  expect(officeTrackingDelta({...type,runs}, "n n", scale, widths)).toBe(0);
});

test("tracking measures displayed case without shifting source run boundaries", () => {
  const widths = new Map([["regular", new Map([["S", 941], ["n", 1076]])]] as const);
  const type = { ...defaultType, font: "Carlito", size: 36, casing: "uppercase" } as const;
  const mixed = { ...type, runs: [{ start: 1, end: 2, casing: "lowercase" as const }] };
  const scale = 2 / 12700;
  const delta = officeTrackingDelta(mixed, "ßN", scale, widths);
  expect(3 * delta + (941 * 2 + 1076) * 36 / 2048).toBeCloseTo(16.5 * 2 + 19);
  expect(delta).toBeCloseTo(officeTrackingDelta({ ...type, casing: "normal" }, "SSn", scale, widths));
});
