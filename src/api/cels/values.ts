import { defaultRepeat } from "../repeat";
import { shadowStyle } from "../shadow";
import { mixInkAlpha, stepProgress } from "./text-steps";
import { mixContour } from "./contour";
import type { Change, TextSteps } from "../animation";
import { effectInk, defaultJoin, textTracking, textWeight, type Typography, type TextRun, type ObjectStyle } from "../style";
import type { Content, Scene } from "../scene";
import { savedStyle } from "../selection-style";
import { mixAngle } from "../morph/contour";
import { fullCircle } from "../arc";

type Fields = Record<string, unknown>;
export function field(root: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((object, key) => (object as Fields)?.[key], root);
}

export function assignField(root: Fields, path: string, value: unknown) {
  const keys = path.split(".");
  if (keys.some(k => k === "__proto__" || k === "constructor" || k === "prototype")) return;
  const last = keys.pop()!;
  let current = root;
  for (const key of keys) current = (current[key] ??= {}) as Fields;
  current[last] = value;
}

// Keyframe snapshots include defaults that an untouched object may omit.
export function animationStyle(saved: ObjectStyle, content?: Content) {
  const style = { radius: 0, blur: 12, depth: 18, ...(saved.effect === "repeat" && defaultRepeat), ...saved };
  if (content?.kind === "image") {
    style.oval ??= 0;
    style.grayscale ??= 0;
    style.brightness ??= 0;
    style.contrast ??= 0;
  }
  if (style.effect === "shadow" || style.effect === "glow") style.effectColor = effectInk(style);
  if (style.effect === "shadow") {
    Object.assign(style, shadowStyle(style));
  }
  if (saved.typography) {
    style.typography = { kerning: true, underline: false, strikethrough: false, bullet: "none", bulletAlign: "auto", bulletFont: "", bulletGap: saved.typography.size / 2, ...saved.typography };
    style.background ??= "#00000000";
  }
  if (content?.kind === "path" || content?.kind === "rectangle") {
    style.strokeJoin ??= defaultJoin(content.kind);
    style.miterLimit ??= 10;
  }
  if (content?.kind === "path" && !content.closed) {
    style.startCap ??= "flat";
    style.endCap ??= "flat";
  }
  return style;
}

export function properties(item: Scene["objects"][string]) {
  const content = item.content.kind === "circle" ? { arc: fullCircle, ...item.content } : item.content;
  const style = animationStyle(savedStyle(item), content);
  const { reveal: _reveal, ...authored } = item;
  return { ...authored, content, style, opacity: item.opacity ?? 1, rotation: item.rotation ?? 0, show: item.show ?? true };
}

// Resolve tracking when a pin reads it. Materializing it in every pose would
// freeze automatic tracking when the user changes the font or size.
export function propertyValue(item: Scene["objects"][string], path: string) {
  const pose = properties(item);
  if (path === "style.typography.fontWeight" && pose.style.typography) return textWeight(pose.style.typography);
  if (path === "style.typography.fontWidth" && pose.style.typography) return pose.style.typography.fontWidth ?? 100;
  if (path === "style.typography.letterSpacing" && pose.style.typography) return textTracking(pose.style.typography);
  return field(pose, path);
}

export function changedFields(a: Fields, b: Fields): Change {
  const patch: Change = {};
  if (a.gradient && !("gradient" in b)) patch.gradient = null;
  for (const [key, value] of Object.entries(b)) {
    if (a[key] === value || ["id", "groups", "children", "frame", "parent", "name", "kind"].includes(key)) continue;
    if (key === "gradient") {
      if (JSON.stringify(a[key]) !== JSON.stringify(value)) patch[key] = value ?? null;
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      const nested = changedFields((a[key] as Fields) ?? {}, value as Fields);
      if (Object.keys(nested).length) patch[key] = nested;
    } else if (JSON.stringify(a[key]) !== JSON.stringify(value)) patch[key] = value;
  }
  return patch;
}

// Merge sparse paths without dropping sibling overrides on the same cel.
export function mergeFields(a: Fields, b: Fields, p = 1, rgb = false, steps?: TextSteps): Change {
  const next: Fields = { ...a };
  for (const [k, v] of Object.entries(b)) {
    // The first paragraph fade starts with every row visible, as in the Rust sampler.
    const prior = a[k] ?? (k === "shear" ? 0 : k === "crop" ? [0,0,0,0]
      : k === "fontWidth" ? 100 : k === "fontWeight" ? textWeight(a as Typography)
      : k === "letterSpacing" ? textTracking({ font: String(a.font), size: Number(a.size) })
      : k === "frameOffset" ? [0, 0] : k === "stretch" ? [1, 1] : k === "paragraphs" && Array.isArray(v) ? v.map(() => 1) : undefined);
    if (k === "gradient" && p >= 1 && v && typeof v === "object" && "kind" in v && "color" in v) {
      next[k] = v;
      continue;
    }
    if ((k === "crop" || k === "shear") && (p < 0 || p > 1)) {
      next[k] = p < 0 ? prior : v;
      continue;
    }
    if (k === "runs" && p !== 1) continue;
    if (p > 0 && p < 1 && typeof prior === "string" && typeof v === "string" &&
        /^#[0-9a-f]{6,8}$/i.test(prior) && /^#[0-9a-f]{6,8}$/i.test(v)) {
      next[k] = `color-mix(in ${rgb ? "srgb" : "oklab"}, ${prior} ${100 * (1-p)}%, ${v})`;
      continue;
    }
    if ((k === "gradient" || k === "tile") && prior && v && typeof v === "object") {
      next[k] = mergeFields(prior as Fields, v as Fields, Math.max(0, Math.min(1, p)), rgb);
      continue;
    }
    if ((k === "gradient" || k === "tile") && !prior && p < 1) continue;
    if (k === "nodes" && a.kind === "path" && p > 0 && p < 1 && Array.isArray(v) && Array.isArray(prior)
      && prior.length >= 2 && v.length >= 2 && (prior.length !== v.length || prior.some((node,i) => node.move !== v[i].move))) {
      next[k] = mixContour(prior, v, !!a.closed, p);
    } else if (typeof v === "number" && typeof prior === "number") {
      if (k === "rotation") next[k] = mixAngle(prior, v, p);
      else if (k === "start" && "sweep" in a && p !== 1) next[k] = (mixAngle(prior, v, p) % 360 + 360) % 360;
      else next[k] = prior + (v - prior) * p;
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      const nested = mergeFields((prior as Fields) ?? {}, v as Fields, p, rgb, steps);
      // Paint ranges can split a word or fill a previously unstyled gap.
      // Keep UTF-16 boundaries discrete while interpolating the ink.
      if (k === "typography" && rgb && p > 0 && p < 1 && "runs" in v && Array.isArray(v.runs)) {
        const runs = (prior as { runs?: TextRun[] })?.runs ?? [];
        const colors: TextRun[] = [];
        // Walk style and unit boundaries together. Only transient samples
        // split a stored run that spans more than one word or character.
        const offsets = steps?.offsets ?? [];
        let i = 0, unit = -1;
        for (const run of v.runs as TextRun[]) {
          for (let start = run.start; start < run.end;) {
            while (offsets[unit + 1] <= start) unit++;
            while (i < runs.length && runs[i].end <= start) i++;
            const old = runs[i]?.start <= start ? runs[i] : undefined;
            const end = Math.min(run.end, offsets[unit + 1] ?? Infinity, old?.end ?? runs[i]?.start ?? Infinity);
            const sampled = { ...run, start, end };
            const phase = steps && unit >= 0 && unit < offsets.length - 1 ? stepProgress(steps, unit, p, steps.fadeRange) : p;
            for (const key of ["fill", "stroke"] as const) {
              const source = old?.[key] ?? a[key];
              const target = run[key];
              if (target && target !== source) {
                sampled[key] = typeof source === "string" && source.startsWith("#") && source.slice(0,7) === target.slice(0,7)
                  ? mixInkAlpha(source, target, phase)
                  : mergeFields({ [key]: source }, { [key]: target }, phase, rgb)[key] as string;
              }
            }
            colors.push(sampled);
            start = end;
          }
        }
        nested.runs = colors;
      }
      next[k] = Array.isArray(prior) ? Object.assign([...prior], nested) : nested;
    } else if (Array.isArray(v) && Array.isArray(prior) && v.length === prior.length && p !== 1) {
      next[k] = Object.values(mergeFields({ ...prior }, { ...v }, p, rgb));
    } else if (p === 1 || k === "show") next[k] = v;
  }
  return next;
}
