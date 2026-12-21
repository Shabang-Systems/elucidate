import { chosenFont } from "./media/document-fonts";
import { clearOverrides } from "./text-format";
import { shallowEqual } from "react-redux";
import type { Scene } from "./scene";
import { defaultFrame, defaultCircle, defaultText, defaultPath, type ObjectStyle, type Typography } from "./style";

export type Paint = Omit<ObjectStyle, "typography">;
export type StylePatch = Partial<Paint> & { typography?: Partial<Typography> | ((type: Typography) => Partial<Typography>) };

export function hasJoins({ content }: Scene["objects"][string]) {
  return content.kind === "rectangle" || content.kind === "path" && content.nodes.length > 2;
}

export function hasCaps(object: Scene["objects"][string]) {
  return object.content.kind === "path" && !object.content.closed;
}

export function hasFill(object: Scene["objects"][string]) {
  return object.content.kind !== "path" || object.content.closed;
}

export function applyMeasuredStyle(object: Scene["objects"][string], style: ObjectStyle | undefined, size?: [number, number]) {
  object.style = style;
  if (size && !object.frame && object.content.kind === "text" && object.content.autoSize) {
    [object.width, object.height] = size;
  }
}

export function savedStyle(object: Pick<Scene["objects"][string], "content" | "style">) {
  if (object.style) return object.style;
  if (object.content.kind === "math") return { ...defaultCircle, fill: defaultText.fill };
  if (object.content.kind === "image" || object.content.kind === "html" || object.content.kind === "svg") return { ...defaultCircle, fill: "#00000000" };
  if (object.content.kind === "frame") return defaultFrame;
  if (object.content.kind === "path") return defaultPath;
  return object.content.kind === "text" ? defaultText : defaultCircle;
}

export function mixedKeys<T extends object>(values: T[]) {
  const mixed = new Set<keyof T>();
  if (values.length < 2) return mixed;
  for (const key of new Set(values.flatMap(value => Object.keys(value) as (keyof T)[]))) {
    if (values.some(value => value[key] !== values[0][key])) mixed.add(key);
  }
  return mixed;
}

// Apply only the edited property. Mixed selections can have unrelated faces and stroke widths.
export function styleChanges(objects: Scene["objects"], ids: string[], patch: StylePatch) {
  const changes: Record<string, ObjectStyle> = {};
  for (const id of ids) {
    if ((patch.startCap || patch.endCap || patch.startCapSize || patch.endCapSize) && !hasCaps(objects[id])) continue;
    if (patch.background && objects[id].content.kind !== "text") continue;
    if ((patch.fill || patch.gradient) && !hasFill(objects[id])) continue;
    const saved = savedStyle(objects[id]);
    if (patch.typography) {
      const type = saved.typography;
      if (!type) continue;
      const change = typeof patch.typography === "function" ? patch.typography(type) : {
        ...patch.typography, ...(patch.typography.face ? clearOverrides(type, "bold", "italic") : {}),
      };
      const typography = { ...type, ...change };
      const fields = (["font", "size", "casing", "letterSpacing", "fontWidth", "fontWeight"] as const).filter(key => change[key] !== undefined);
      if (change.fontWeight !== undefined) Object.assign(typography, clearOverrides(typography, "bold"));
      if (fields.length) Object.assign(typography, clearOverrides(typography, ...fields));
      if (change.font && objects[id].pdf) typography.font = chosenFont(objects[id], change.font);
      if (!shallowEqual(type, typography)) changes[id] = { ...saved, typography };
    } else {
      const next = { ...saved, ...patch, typography: saved.typography };
      if (patch.stroke && !next.strokeWidth && !next.typography?.runs?.some(run => run.strokeWidth)) next.strokeWidth = 1;
      const paint = (["fill", "stroke", "strokeWidth"] as const).filter(key => patch[key] !== undefined);
      if (paint.length && next.typography?.runs?.length) {
        const overrides = clearOverrides(next.typography, ...paint);
        if (overrides.runs) next.typography = { ...next.typography, ...overrides };
      }
      if (!shallowEqual(saved, next)) changes[id] = next;
    }
  }
  return changes;
}
