import { expect, test } from "bun:test";
import { STRINGS } from "../src/assets/strings.js";
import { journey, steps } from "../src/views/Tutorial/steps";
import { constrainArm, hub } from "../src/views/Tutorial/arm";

test("each tutorial instruction leaves room for Skip, Next and its shortcut", () => {
  for (const step of journey) {
    const words = STRINGS.tutorial[step].split(/\s+/);
    const shortcut = steps[step] ? STRINGS.tutorial.shortcut.split(/\s+/).length + 1 : 0;
    const controls: Record<string, number> = {frame:1, move:2, shadows:2, play:2, lockX:2, lockY:2, lock:2, orbit:2, advance:1, share:1, html:5};
    expect(words.length + 2 + shortcut + (controls[step] ?? 0)).toBeLessThanOrEqual(10);
  }
});

test("dragging and resizing the tutorial arm respect its locked distance", () => {
  for (const distance of [50, 120, 135]) {
    const point = constrainArm({ x: hub.x - 300, y: hub.y + 400 }, distance);
    expect(point.x).toBeCloseTo(hub.x - 0.6 * distance);
    expect(point.y).toBeCloseTo(hub.y + 0.8 * distance);
  }
});
