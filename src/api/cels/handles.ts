import { strokeJoins } from "../style";
import { STRINGS } from "../../assets/strings.js";
import type { Change } from "../animation";
import { field } from "./values";

const { properties: type, layout } = STRINGS;
const sizing = { fill: layout.fill, fixed: layout.fixed, hug: layout.hug };
const positions = { start: layout.start, center: layout.center, end: layout.end };
export const choices: Record<string, Record<string,string>> = {
  "style.strokeJoin": Object.fromEntries(strokeJoins.map(v => [v, STRINGS.appearance[v]])),
  "style.startCap": type.caps, "style.endCap": type.caps,
  "style.typography.face": type.faces, "style.typography.bullet": type.bullets,
  "style.typography.bulletAlign": { auto: type.autoAlign, start: type.left, end: type.right },
  "style.typography.align": { left: type.left, center: type.center, right: type.right },
  "style.typography.vertical": { top: type.top, middle: type.middle, bottom: type.bottom },
  "style.typography.casing": type.cases,
  "content.layout.direction": { row: layout.row, column: layout.column },
  "content.layout.align": { ...positions, stretch: layout.stretch },
  "content.layout.justify": { ...positions, spaceAround: layout.spaceAround, spaceBetween: layout.spaceBetween, spaceEvenly: layout.spaceEvenly },
  "sizing.width": sizing, "sizing.height": sizing,
};

const labels: Record<string, unknown> = {
  ...STRINGS.appearance, ...STRINGS.layout, ...STRINGS.animation, ...STRINGS.properties,
  basisWidth: layout.width, basisHeight: layout.height, bullet: type.bulletStyle,
  strokeWidth: STRINGS.properties.weight, align: STRINGS.properties.horizontal, text: STRINGS.editor.text,
  handle: STRINGS.editor.tangent, incoming: STRINGS.editor.tangent,
};

export function labelFor(path: string) {
  if (path === "content.layout.align") return layout.align;
  if (path === "sizing.width") return layout.width + " · " + layout.sizing;
  if (path === "sizing.height") return layout.height + " · " + layout.sizing;
  if (path === "sizing.weight") return layout.weight;
  const parts = path.split(".");
  const key = parts.pop()!;
  const label = typeof labels[key] === "string" ? labels[key] : key;
  if (parts[1] === "nodes") return [STRINGS.editor.anchor, Number(parts[2]) + 1, parts[3] && labels[parts[3]], label].filter(Boolean).join(" ");
  if (/^\d+$/.test(key)) return labels[parts[parts.length - 1]] + " " + STRINGS.layout.sides[Number(key)];
  return label;
}

export function limits(path: string): [number, number] {
  const key = path.split(".").pop()!;
  if (key === "fontWeight") return [1, 1000];
  if (key === "fontWidth") return [50, 200];
  if (key === "letterSpacing") return [-1024, 1024];
  if (key === "miterLimit") return [1, 10000];
  if (key === "repeatCount") return [1, 128];
  if (key === "repeatX" || key === "repeatY") return [-1000, 1000];
  if (key === "radius") return [0, 10000];
  if (key === "contrast" || key === "brightness") return [-100, 100];
  if (key === "oval" || key === "grayscale" || key === "blur" || key === "depth" || key === "strokeWidth") return [0, 100];
  if (key === "lineHeight") return [50, 500];
  if (key === "size") return [1, 1024];
  if (key === "bulletGap") return [0, 1024];
  if (key === "start") return [0, 360];
  if (key === "shadowOriginX" || key === "shadowOriginY") return [0, 100];
  if (key === "shadowSkewX" || key === "shadowSkewY") return [-89.99999, 89.99999];
  if (key === "shadowScaleX" || key === "shadowScaleY") return [-100000, 100000];
  if (key === "opacity") return [0, 1];
  if (key === "ratio") return [0, 99];
  if (key === "sweep") return [-360, 360];
  if (["width", "height", "weight", "size", "lineHeight", "basisWidth", "basisHeight"].includes(key)) return [1, 100000];
  if (["x", "y", "rotation", "angle", "start", "shadowX", "shadowY"].includes(key)) return [-100000, 100000];
  return [0, 100000];
}

export function unset(change: Change, path: string) {
  const keys = path.split(".");
  const key = keys.pop()!;
  const parent = keys.length ? field(change, keys.join(".")) : change;
  if (Array.isArray(parent)) {
    const sparse: Change = { ...parent };
    delete sparse[key];
    const container = keys.length === 1 ? change : field(change, keys.slice(0,-1).join(".")) as Change;
    container[keys[keys.length - 1]] = sparse;
  } else if (parent && typeof parent === "object") delete (parent as Change)[key];
}
