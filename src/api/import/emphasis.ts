import { textParts } from "../text-runs";
import type { TextRun } from "../style";
import { child, first } from "./xml";

// DrawingML uses different attributes for a shape's paint and its label.
export const paintChannels = [
  { attribute: "fillcolor", field: "fill", text: false, preset: 1, enable: [["fill.type", "solid"], ["fill.on", "true"]] },
  { attribute: "stroke.color", field: "stroke", text: false, preset: 7, enable: [["stroke.on", "true"]] },
  { attribute: "style.color", field: "fill", text: true, preset: 3, enable: [] },
] as const;

// Keep boundaries even when two adjacent runs now share a color. Each
// needs its own starting ink while the transition is in progress.
export function paintTextRange(runs: TextRun[], from: number, to: number, fill: string) {
  return [
    ...runs.filter(run => run.start < from).map(run => ({ ...run, end: Math.min(run.end, from) })),
    ...textParts(runs, from, to).map(part => ({ ...part, fill })),
    ...runs.filter(run => run.end > to).map(run => ({ ...run, start: Math.max(run.start, to) })),
  ];
}

// The three color presets share an HSL rotation, expressed in 1/60000°.
export function writeHue(clock: Element, hue: number) {
  const colors = clock.getElementsByTagNameNS("*", "animClr");
  const channels = Array.from(colors, c => child(child(c, "by"), "hsl"));
  if (!channels.length || channels.some(c => !c)) return false;
  clock.setAttribute("presetID", hue === 120 ? "21" : hue === -120 ? "22" : "23");
  for (const hsl of channels) hsl!.setAttribute("h", String(Math.round(hue * 60000)));
  return true;
}

// PowerPoint stores the same amount on a style command and an image filter.
export function writeOpacity(clock: Element, opacity: number) {
  const value = first(clock, "strVal");
  if (!value || first(clock, "attrName")?.textContent !== "style.opacity") return false;
  const filters = Array.from(clock.getElementsByTagNameNS("*", "animEffect"));
  for (const filter of filters) {
    const options = filter.getAttribute("prLst");
    if (filter.getAttribute("filter") !== "image" || (options && !/^opacity:\s*[.\d]+\s*$/.test(options))) return false;
  }
  value.setAttribute("val", String(opacity));
  for (const filter of filters) filter.setAttribute("prLst", "opacity: " + opacity);
  return true;
}
