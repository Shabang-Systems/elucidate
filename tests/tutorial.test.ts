import { expect, test } from "bun:test";
import { STRINGS } from "../src/assets/strings.js";
import { addSteps, journey, steps } from "../src/views/Tutorial/steps";

test("each tutorial prompt and its shortcut fit in ten words", () => {
  const bindings = { ...steps, templates: "", compare: "", export: "", practiceDone: "", choose: "" };
  for (const step of Object.keys(bindings) as (keyof typeof bindings)[]) {
    if (step === "finish") continue; // Closing credits have no exercise controls.
    const words = STRINGS.tutorial[step].split(/\s+/);
    const shortcut = bindings[step] ? STRINGS.tutorial.shortcut.split(/\s+/).length + 1 : 0;
    expect(words.length + shortcut).toBeLessThanOrEqual(10);
  }
});

test("each new pose starts with a keyframe and Practice comes before the closing screen", () => {
  expect(addSteps.map(step => journey[journey.indexOf(step) + 1])).toEqual(["move", "visibility", "show"]);
  expect(journey.slice(journey.indexOf("present"))).toEqual(["present", "practice", "finish"]);
});
