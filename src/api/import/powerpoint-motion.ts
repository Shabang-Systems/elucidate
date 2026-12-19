import { child, first } from "./xml";
import { flightEdges } from "../cels/flight";
import { objectEffects } from "../cels/object-effects";
import { zoomEffects } from "../cels/zoom";

// Only the file converters use preset numbers, edge bit masks and axis expressions.
const ids = { crawl: 7, peek: 12, spiral: 15, stretch: 17, swivel: 19 };
const directions = { top: 1, right: 2, bottom: 4, left: 8, center: 0, horizontal: 10, vertical: 5 };
export const movementPresets = Object.fromEntries(Object.entries(objectEffects).map(([name, effect]) =>
  [name, { id: ids[effect.kind], subtype: directions[effect.direction] }]));

export const flightPresets = Object.fromEntries(Object.entries(flightEdges).map(([name, {x,y}]) =>
  [name, (x < 0 ? 8 : x > 0 ? 2 : 0) | (y < 0 ? 1 : y > 0 ? 4 : 0)]));

type ZoomPreset = typeof zoomEffects[string] & { enter: number; exit: number; expression: string };
export const zoomPresets: Readonly<Record<string, ZoomPreset>> = {
  scale: { ...zoomEffects.scale, enter: 16, exit: 32, expression: "0" },
  zoomFade: { ...zoomEffects.zoomFade, enter: 16, exit: 32, expression: "0" },
  zoomLarge: { ...zoomEffects.zoomLarge, enter: 32, exit: 16, expression: "4" },
  zoomSmaller: { ...zoomEffects.zoomSmaller, enter: 272, exit: 288, expression: "2/3" },
  zoomLarger: { ...zoomEffects.zoomLarger, enter: 288, exit: 272, expression: "4/3" },
  zoomCenter: { ...zoomEffects.zoomCenter, enter: 528, exit: 544, expression: "0" },
  zoomBottom: { ...zoomEffects.zoomBottom, enter: 36, exit: 20, expression: "(6*min(max(ppt_w*ppt_h,.3),1)-7.4)/-.7" },
};

// A single transform has one local clock. Composite presets can have
// several independent clocks, so none describes the whole effect.
export function transformClock(node: Element) {
  const kind = node.getAttribute("presetClass");
  if (kind !== "emph" && kind !== "path") return;
  const behaviors = node.getElementsByTagNameNS("*", "cBhvr");
  if (behaviors.length === 1 && ["animMotion", "animRot", "animScale"].some(tag => first(node, tag)))
    return child(behaviors[0], "cTn");
}
