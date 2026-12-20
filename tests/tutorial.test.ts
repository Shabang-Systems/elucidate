import { expect, test } from "bun:test";
import { STRINGS } from "../src/assets/strings.js";
import { journey, steps } from "../src/views/Tutorial/steps";
import { armOrigin, constrainArm } from "../src/views/Tutorial/arm";

test("each tutorial instruction leaves room for Skip, Next and its shortcut", () => {
  for (const step of journey) {
    const words = STRINGS.tutorial[step].split(/\s+/);
    const shortcut = steps[step] ? STRINGS.tutorial.shortcut.split(/\s+/).length + 1 : 0;
    const controls: Record<string, number> = {frame:1, move:2, shadows:2, play:2, measure:2, span:2, anchor:2, midpoint:2, design:2, lockX:4, lockY:4, lock:4, orbit:4, advance:1, share:1, html:5};
    expect(words.length + 2 + shortcut + (controls[step] ?? 0)).toBeLessThanOrEqual(10);
  }
});

test("dragging and resizing the tutorial arm respect its locked distance", () => {
  const hub = armOrigin({ x: 440, y: 180 });
  for (const distance of [50, 120, 135]) {
    const point = constrainArm(hub, { x: hub.x - 300, y: hub.y + 400 }, distance);
    expect(point.x).toBeCloseTo(hub.x - 0.6 * distance);
    expect(point.y).toBeCloseTo(hub.y + 0.8 * distance);
  }
});

test("the lesson anchors the circle where it landed and keeps both handles reachable", () => {
  for (const x of [0, 80, 320, 500, 640]) {
    for (const y of [0, 95, 180, 310, 360]) {
      const hub = armOrigin({ x, y });
      const radius = Math.hypot(x - hub.x, y - hub.y);
      const start = constrainArm(hub, { x, y }, radius);
      expect(start.x).toBeCloseTo(x);
      expect(start.y).toBeCloseTo(y);
      for (const target of [{ x: -20, y }, { x: 660, y }, { x, y: -20 }, { x, y: 380 }]) {
        const point = constrainArm(hub, target, 180);
        expect(Math.hypot(point.x - hub.x, point.y - hub.y)).toBeCloseTo(180);
        expect(point.x >= 0 && point.x <= 640 && point.y >= 0 && point.y <= 360).toBe(true);
      }
    }
  }
});
