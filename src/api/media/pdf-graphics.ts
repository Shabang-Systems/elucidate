import { blends, defaultFrame, transparent } from "../style";
import type { Artwork, Graphics } from "./pdf";
import type { SoftMask } from "./pdf-mask";
import type { Isolation, MaskLayer } from "./pdf-mask-layout";

// Direct stroke operators and extended graphics dictionaries set the same fields.
export function applyGraphics(state: Graphics, key: string, value: unknown) {
  if (key === "BM") state.blend = blends.find(mode => mode === value);
  if (key === "D" && Array.isArray(value)) state.dash = value as [number[], number];
  if (typeof value !== "number") return;
  if (key === "LC") state.cap = value;
  if (key === "LJ") state.join = value;
  if (key === "ML") state.miter = value;
  if (key === "ca") state.alpha = value;
  if (key === "CA") state.strokeAlpha = value;
  if (key === "LW") state.width = Math.abs(value);
}

// A group starts with normal paint. Resetting its inner graphics state must
// leave the enclosing transparency mask and blend in effect.
export function groupGraphics(state: Graphics, isolated = false, knockout = false): Graphics {
  const { blend, alpha: opacity, mask } = state;
  // A nested form inside a knockout group replaces earlier siblings as one shape.
  const composite = isolated || knockout || mask || blend || opacity !== 1 || !!state.isolation?.[state.isolation.length - 1]?.knockout;
  const group: Isolation = { blend, opacity };
  if (mask) group.mask = mask;
  if (knockout) group.knockout = isolated ? "isolated" : "backdrop";
  return {
    ...state,
    // Group effects apply once to the assembled paint, including overlaps.
    isolation: composite ? [...(state.isolation ?? []), group] : state.isolation,
    mask: undefined, blend: undefined, alpha: 1, strokeAlpha: 1,
  };
}

export function paintComposite(state: Graphics, item: Artwork, masks: Map<number, MaskLayer>, index: number, stencil?: SoftMask) {
  const { blend, mask } = state;
  if (blend) item.style = { ...(item.style ?? { ...defaultFrame, fill: transparent }), blend };
  if (stencil || mask || item.clipMasks || item.beforeCrop || state.isolation) {
    const active = mask ? [mask] : [];
    if (stencil) active.push(stencil);
    const { beforeCrop } = item;
    if (beforeCrop) {
      beforeCrop.masks.unshift(...active);
      delete item.beforeCrop;
    }
    if (item.clipMasks) {
      active.push(...item.clipMasks);
      delete item.clipMasks;
    }
    masks.set(index, { original: item, isolation: state.isolation, masks: active, beforeCrop });
  }
}

function paintAlpha(color: string, alpha: number) {
  if (alpha === 1 || color === transparent) return color;
  return color.slice(0,7) + Math.round(Math.max(0,Math.min(1,alpha))*255).toString(16).padStart(2,"0");
}

export function pdfPaint(state: Graphics, fill: boolean, stroke: boolean) {
  const t = state.transform;
  const scale = Math.sqrt(Math.abs(t.a * t.d - t.b * t.c));
  // A combined PDF paint can have independent fill and stroke opacities.
  const separate = fill && stroke && state.alpha !== state.strokeAlpha;
  const style = {
    fill: fill ? paintAlpha(state.fill,separate ? state.alpha : 1) : transparent,
    stroke: paintAlpha(state.stroke,separate ? state.strokeAlpha : 1),
    strokeWidth: stroke ? Math.min(100, state.width * scale || 1) : 0,
  };
  const opacity = separate ? 1 : fill ? state.alpha : state.strokeAlpha;
  return { style, opacity };
}
