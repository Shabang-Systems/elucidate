import { SHORTCUTS } from "../../shotcuts.js";

const editor = SHORTCUTS.views.editor;
const animation = SHORTCUTS.components.animation;
export const steps = {
  start: "",
  slide: editor.slide,
  place: "",
  circle: editor.circle,
  draw: "",
  templates: editor.templates,
  animation: editor.animation,
  frame: animation.next,
  move: "",
  motion: "",
  duration: "",
  play: animation.play,
  hideFrame: "",
  visibility: animation.visibility,
  hide: "",
  showFrame: "",
  show: "",
  design: editor.animation,
  border: "",
  connect: "",
  startHere: "",
  stopHere: "",
  present: editor.present[0],
  practice: "",
  finish: "",
} as const;
export const journey = Object.keys(steps) as (keyof typeof steps)[];
// Inspecting the first pose temporarily suspends the current exercise.
export type Step = keyof typeof steps | "compare";

export const connectionSteps: Step[] = ["border", "connect", "startHere", "stopHere", "present"];
export const addSteps: (keyof typeof steps)[] = ["frame", "hideFrame", "showFrame"];
