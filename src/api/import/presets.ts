import definitions from "../../../vendor/drawingml/presets.json";
import { segments, traceCurve } from "./curve";
import { child } from "./xml";

const radians = Math.PI / 10_800_000;
const presets = new Map<string, {
  avLst: string[]; gdLst: string[]; paths: { w?: number; h?: number; commands: string[][]; fill: string; stroke: boolean }[];
}>(Object.entries(definitions));

// DrawingML angles are in 60,000ths of a degree. A guide may refer to an
// earlier guide of the same name, so evaluate strictly in document order.
function evaluate(op: string, a: number, b: number, c: number) {
  switch (op) {
    case "val": return a;
    case "+-": return a + b - c;
    case "*/": return c ? a * b / c : 0;
    case "+/": return c ? (a + b) / c : 0;
    case "?:": return a > 0 ? b : c;
    case "pin": return Math.max(a, Math.min(b, c));
    case "abs": return Math.abs(a);
    case "min": return Math.min(a, b);
    case "max": return Math.max(a, b);
    case "mod": return Math.hypot(a, b, c);
    case "sqrt": return Math.sqrt(Math.max(0, a));
    case "at2": return Math.atan2(b, a) / radians;
    case "sin": return a * Math.sin(b * radians);
    case "cos": return a * Math.cos(b * radians);
    case "tan": return a * Math.tan(b * radians);
    case "cat2": return a * Math.cos(Math.atan2(c, b));
    case "sat2": return a * Math.sin(Math.atan2(c, b));
    default: return NaN;
  }
}

export function geometryGuides(geometry: Element, w: number, h: number) {
  const preset = presets.get(geometry.getAttribute("prst") ?? "");
  if (!preset && geometry.localName !== "custGeom") return;
  const values = new Map(Object.entries({
    w, h, l: 0, t: 0, r: w, b: h, hc: w/2, vc: h/2, ss: Math.min(w,h), ls: Math.max(w,h),
  }));
  const resolve = (key: string): number => {
    if (values.has(key)) return values.get(key)!;
    const part = /^(w|h|ss)d(\d+)$/.exec(key);
    if (part) return values.get(part[1])! / Number(part[2]);
    const angle = /^(\d*)cd(\d+)$/.exec(key);
    return angle ? 21_600_000 * Number(angle[1] || 1) / Number(angle[2]) : Number(key);
  };
  const adjustments = Array.from(child(geometry, "avLst")?.children ?? []);
  const define = (name: string, formula: string) => {
    const [op, ...args] = formula.trim().split(/\s+/, 4);
    const [a,b,c] = args.map(resolve);
    values.set(name, evaluate(op,a,b,c));
  };
  if (preset) {
    const overrides = new Map(adjustments.map(gd => [gd.getAttribute("name"), gd.getAttribute("fmla")]));
    for (const list of [preset.avLst, preset.gdLst]) {
      for (const line of list) {
        const boundary = line.search(/\s/);
        const name = line.slice(0, boundary);
        const custom = list === preset.avLst && overrides.get(name);
        define(name, custom || line.slice(boundary + 1));
      }
    }
  } else {
    for (const gd of [...adjustments, ...Array.from(child(geometry, "gdLst")?.children ?? [])]) {
      const name = gd.getAttribute("name"), formula = gd.getAttribute("fmla");
      if (name && formula) define(name, formula);
    }
  }
  return { preset, resolve, w, h };
}

export function presetCurves(geometry: Element, w: number, h: number, flipH = false, flipV = false) {
  const guides = geometryGuides(geometry, w, h);
  if (!guides?.preset) return [];
  const { preset, resolve } = guides;
  return preset.paths.flatMap(({commands,fill,stroke,w:width,h:height}) => {
    if (fill === "none" && !stroke) return [];
    const content = traceCurve(segments(commands.map(([kind,...args]) => [kind,...args.map(resolve)])),
      width ?? w, height ?? h, flipH, flipV);
    return content ? [{content, fill, stroke}] : [];
  });
}
