import { SHORTCUTS } from "../../shotcuts.js";

const editor = SHORTCUTS.views.editor;
const animation = SHORTCUTS.components.animation;
export const steps = {
  start: "",
  slide: editor.slide,
  place: "",
  circle: editor.circle,
  draw: "",
  animation: editor.animation,
  frame: animation.next,
  move: "",
  shadows: "",
  play: animation.play,
  measure: animation.measure,
  span: "",
  anchor: "",
  lockX: "",
  lockY: "",
  midpoint: "",
  lock: "",
  orbit: "",
  design: editor.animation,
  present: editor.present[0],
  advance: SHORTCUTS.views.player.next[0],
  share: "",
  html: "",
} as const;
export const journey = Object.keys(steps) as (keyof typeof steps)[];
// Inspecting the first pose temporarily suspends the current exercise.
export type Step = keyof typeof steps | "compare";

export const measuredSteps: Step[] = ["anchor","lockX","lockY","midpoint","lock","orbit"];
