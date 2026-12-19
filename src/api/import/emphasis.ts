import { textParts, type Marks } from "../text-runs";
import type { TextRun } from "../style";
import { child, first } from "./xml";

// DrawingML uses different attributes for a shape's paint and its label.
export const paintChannels = [
  { attribute: "fillcolor", field: "fill", text: false, preset: 1, enable: [["fill.type", "solid"], ["fill.on", "true"]] },
  { attribute: "stroke.color", field: "stroke", text: false, preset: 7, enable: [["stroke.on", "true"]] },
  { attribute: "style.color", field: "fill", text: true, preset: 3, enable: [] },
] as const;

// Set commands wrap the destination in a color variant. An animated
// color holds the same DrawingML color directly under its destination.
export function paintDestination(command?: Element) {
  if (!command) return;
  const to = child(command, "to");
  const target = command.localName === "set" ? child(to, "clrVal") : to;
  if (!target) return;
  const name = first(command, "attrName")?.textContent;
  const channel = paintChannels.find(c => c.attribute === name);
  if (channel) return { channel, target };
}

// Text switches use a discrete set action. Shape paint can also contain
// setup switches (fill.on, stroke.on), which do not format the label.
export function textEmphasis(action: Element): Marks | undefined {
  const name = first(action, "attrName")?.textContent;
  const raw = child(action, "to")?.firstElementChild?.getAttribute("val")?.trim();
  if (!raw) return;
  if (name === "style.fontFamily") return { font: raw };
  const value = raw.toLowerCase();
  if (name === "style.fontWeight" && ["bold","normal","400","700"].includes(value))
    return { bold: value === "bold" || value === "700" };
  if (name === "style.fontStyle" && ["italic","normal"].includes(value))
    return { italic: value === "italic" };
  if (["true","false","1","0"].includes(value)) {
    const enabled = value === "true" || value === "1";
    if (name === "style.textDecorationUnderline") return { underline: enabled };
    if (name === "style.textDecorationLineThrough") return { strikethrough: enabled };
  }
}

// Split independent commands, keeping paint setup switches with their effect.
// Compose the scaled box before rotating it about the shared center.
export function emphasisActions(node: Element) {
  if (node.getAttribute("presetClass") !== "emph") return [];
  const count = node.getElementsByTagNameNS("*", "cBhvr").length;
  const sets = Array.from(node.getElementsByTagNameNS("*", "set"));
  const switches = sets.filter(action => textEmphasis(action) || paintDestination(action));
  if (sets.length === count) return switches;
  // Explicit color destinations can target different layers and clocks.
  // Relative hue commands together represent one rotation of the object.
  const colors = Array.from(node.getElementsByTagNameNS("*", "animClr"));
  if (colors.length && colors.length + sets.length === count &&
      colors.every(color => child(color, "to"))) {
    return [...colors, ...switches];
  }
  if (count < 2 || sets.length) return [];
  const transforms = ["animScale", "animRot"].flatMap(tag => Array.from(node.getElementsByTagNameNS("*", tag)));
  return transforms.length === count ? transforms : [];
}

// Keep boundaries even when two adjacent runs now share a color. Each
// needs its own starting ink while the transition is in progress.
export function formatTextRange(runs: TextRun[], from: number, to: number, marks: Marks) {
  return [
    ...runs.filter(run => run.start < from).map(run => ({ ...run, end: Math.min(run.end, from) })),
    ...textParts(runs, from, to).map(part => ({ ...part, ...marks })),
    ...runs.filter(run => run.end > to).map(run => ({ ...run, start: Math.max(run.start, to) })),
  ];
}

// The three color presets share an HSL rotation, expressed in 1/60000°.
export function writeHue(clock: Element, hue: number) {
  const colors = clock.getElementsByTagNameNS("*", "animClr");
  const channels = Array.from(colors, c => child(child(c, "by"), "hsl"));
  if (!channels.length || channels.some(c => !c)) return false;
  clock.setAttribute("presetID", hue === 120 ? "21" : hue === -120 ? "22" : "23");
  channels.forEach((hsl, i) => {
    colors[i].setAttribute("dir", hue < 0 ? "ccw" : "cw");
    hsl!.setAttribute("h", String(Math.round(hue * 60000)));
  });
  return true;
}

export function opacityValue(clock: Element) {
  const target = child(first(clock, "set"), "to") ?? clock;
  return first(target, "strVal") ?? first(target, "fltVal");
}

// PowerPoint stores the same amount on a style command and an image filter.
export function writeOpacity(clock: Element, opacity: number) {
  const value = opacityValue(clock);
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
