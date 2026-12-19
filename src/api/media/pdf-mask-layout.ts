import type { SoftMask } from "./pdf-mask";
import type { ObjectStyle } from "../style";
import type { Box } from "../scene";

type Placement = Box & { rotation?: number };
type Source = { pdf?: string; pdfPage?: number; pdfIndex?: number; content?: { kind: string; pathCrop?: boolean } };
export type Isolation = { mask?: SoftMask; knockout?: "isolated" | "backdrop"; blend?: ObjectStyle["blend"]; opacity: number };
export type ImageMask = { original: Placement; masks: SoftMask[] };
export type MaskLayer = ImageMask & { isolation?: Isolation[]; beforeCrop?: ImageMask };
export const documentMasks = new Map<string, Map<number, MaskLayer>[]>();

export function sourceMask({ pdf, pdfPage = 1, pdfIndex, content }: Source): MaskLayer | undefined {
  if (!pdf || pdfIndex === undefined) return;
  const layer = documentMasks.get(pdf)?.[pdfPage - 1]?.get(pdfIndex);
  if (layer?.beforeCrop && !content?.pathCrop) return { ...layer.beforeCrop, isolation: layer.isolation };
  return layer?.masks.length || layer?.isolation ? layer : undefined;
}

// Only the outermost isolated group can sample paint outside the page.
export function blendsWithBackdrop(style?: ObjectStyle, layer?: MaskLayer) {
  const group = layer?.isolation?.[0];
  return ((group ? group.blend : style?.blend) ?? "normal") !== "normal";
}

// Map the source page into the original unrotated local box. Applying the
// current box last keeps the mask attached during moves, scales and rotations.
export function maskTransform(original: Placement, current: Box, rotation = 0) {
  return new DOMMatrix().translate(current.x + current.width / 2, current.y + current.height / 2)
    .rotate(rotation)
    .scale(current.width / original.width, current.height / original.height)
    .rotate(-(original.rotation ?? 0))
    .translate(-original.x - original.width / 2, -original.y - original.height / 2);
}

// Each group has one shared identity in its source page. Splitting on gaps
// keeps unrelated artwork in place when individual objects are reordered.
export function isolationRuns(items: (Source & { id: string; parent?: string | null; groups?: string[] })[],
  cached: ReadonlyMap<string, unknown>) {
  const runs: { group: Isolation; start: number; end: number }[] = [];
  if (!documentMasks.size) return runs;
  const active: typeof runs = [];
  for (const [index, item] of items.entries()) {
    if (!item.pdf || cached.has(item.id)) continue;
    const groups = sourceMask(item)?.isolation;
    if (!groups) continue;
    const last = items[index - 1];
    const samePage = last && last.parent === item.parent &&
      last.groups?.[last.groups.length - 1] === item.groups?.[item.groups.length - 1];
    for (const [depth, group] of groups.entries()) {
      const prior = active[depth];
      if (samePage && prior?.group === group && prior.end === index) prior.end++;
      else {
        active[depth] = { group, start: index, end: index + 1 };
        runs.push(active[depth]);
      }
    }
  }
  // Compose the inner groups before wrapping their parents.
  return runs.reverse();
}
