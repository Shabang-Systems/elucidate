import { expect, test } from "bun:test";
import { gradientAxis, gradientStops, insertGradientStop } from "../src/api/gradient";

test("a diagonal follows the box while a fixed angle stays at 45 degrees", () => {
  const gradient = { kind: "diagonal", color: "#FFFFFF" } as const;
  const diagonal = gradientAxis(gradient, 400, 100);
  expect(diagonal.x2).toBeCloseTo(1);
  expect(diagonal.y2).toBeCloseTo(1);
  const fixed = gradientAxis({ ...gradient, scaled: false }, 400, 100);
  expect((fixed.y2-fixed.y1)/100).toBeCloseTo((fixed.x2-fixed.x1)/400, 6);
  expect(fixed.x1 + fixed.x2).toBeCloseTo(1);
  expect(fixed.y1 + fixed.y2).toBeCloseTo(1);
});

test("adding a stop splits the widest gap and preserves the old stops", () => {
  const gradient = { kind: "vertical", color: "#FFFFFF", stops: [{ offset: 0.25, color: "#00000000" }] } as const;
  const original = { ...gradient, stops: [...gradient.stops] };
  const stops = insertGradientStop("#FFFFFF", original);
  expect(stops).toEqual([...original.stops, { offset: 0.625, color: "#80808080" }]);
  expect(gradientStops("#FFFFFF", original)).toHaveLength(3);
  expect(insertGradientStop("#000000", { kind: "radial", color: "#FFFFFF" }))
    .toEqual([{ offset: 0.5, color: "#808080" }]);
});
