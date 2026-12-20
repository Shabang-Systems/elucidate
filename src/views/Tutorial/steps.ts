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
export type Step = keyof typeof steps;
export const journey = Object.keys(steps) as Step[];

export const measuredSteps: Step[] = ["anchor","lockX","lockY","midpoint","lock","orbit"];
export const constraintSteps: Step[] = ["measure","span",...measuredSteps];
