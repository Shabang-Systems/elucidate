import { entrance, type Animation } from "../animation";
import { defaultText, type ObjectStyle, type Typography } from "../style";
import { textParts } from "../text-runs";
import type { Layer } from "./deck";

export type TextBuild = { frame: string; from: number; to: number; show: boolean };

// The first action on each character determines its initial visibility.
// Keep the original ink separate so later entrances restore all run colors.
export function applyTextVisibility(data: Animation, owner: string, layer: Layer, builds: TextBuild[]) {
  if (layer.content.kind !== "text" || !builds.length) return;
  const { id, content: { text } } = layer;
  const hidden = new Uint8Array(text.length);
  for (let i = builds.length - 1; i >= 0; i--) {
    const { from, to, show } = builds[i];
    hidden.fill(Number(show), from, to);
  }

  let ink = layer.style ?? defaultText;
  let index = 0;
  const initial = entrance(data, owner).changes[id] ??= {};
  for (const frame of [owner, ...data.sequences[owner].map(f => f.id)]) {
    const change = frame === owner ? initial : data.transitions[frame].changes[id];
    if (!change) continue;
    const style = change.style as Partial<ObjectStyle> | undefined;
    if (frame !== owner && builds[index]?.frame !== frame && !style?.typography?.runs && !style?.fill && !style?.stroke) continue;
    const type = { ...ink.typography, ...style?.typography } as Typography;
    const paint = { ...ink, ...style, typography: type };
    const mask = change.timing?.autoReverse ? hidden.slice() : hidden;
    while (builds[index]?.frame === frame) {
      const { from, to, show } = builds[index++];
      mask.fill(Number(!show), from, to);
    }
    if (!change.timing?.autoReverse) ink = paint;

    // Supply both endpoints, including inherited ink, for RGB interpolation.
    const runs = [];
    for (const part of textParts(type.runs, 0, text.length)) {
      for (let start = part.start; start < part.end;) {
        let end = start + 1;
        while (end < part.end && mask[end] === mask[start]) end++;
        const run = { ...part, start, end };
        for (const key of ["fill", "stroke"] as const) {
          if (key === "stroke" && !(part.strokeWidth ?? paint.strokeWidth)) continue;
          const color = part[key] ?? paint[key];
          run[key] = mask[start] ? color.slice(0, 7) + "00" : color;
        }
        runs.push(run);
        start = end;
      }
    }
    change.style = { ...style, typography: { ...style?.typography, runs } };
  }
}
