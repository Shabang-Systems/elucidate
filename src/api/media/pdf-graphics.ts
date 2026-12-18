import { blends, defaultFrame, transparent } from "../style";
import type { Artwork, Graphics } from "./pdf";
import type { SoftMask } from "./pdf-mask";
import type { MaskLayer } from "./pdf-mask-layout";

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
export function groupGraphics(state: Graphics): Graphics {
  return {
    ...state,
    groupMasks: state.mask ? [...state.groupMasks, state.mask] : state.groupMasks,
    groupBlend: state.blend ?? state.groupBlend,
    groupAlpha: state.groupAlpha * state.alpha,
    mask: undefined, blend: undefined, alpha: 1, strokeAlpha: 1,
  };
}

export function paintComposite(state: Graphics, item: Artwork, masks: Map<number, MaskLayer>, index: number, stencil?: SoftMask) {
  const blend = state.blend ?? state.groupBlend;
  if (blend) item.style = { ...(item.style ?? { ...defaultFrame, fill: transparent }), blend };
  if (state.groupAlpha !== 1) item.opacity = (item.opacity ?? 1) * state.groupAlpha;
  if (stencil || state.mask || state.groupMasks.length) {
    const active = state.mask ? [...state.groupMasks, state.mask] : state.groupMasks;
    masks.set(index, { original: item, masks: stencil ? [...active, stencil] : active });
  }
}
