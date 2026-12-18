import type { SoftMask } from "./pdf-mask";
import type { Box } from "../scene";

type Placement = Box & { rotation?: number };
type Source = { pdf?: string; pdfPage?: number; pdfIndex?: number };
export type MaskLayer = { original: Placement; masks: SoftMask[] };
export const documentMasks = new Map<string, Map<number, MaskLayer>[]>();

export function sourceMask({ pdf, pdfPage = 1, pdfIndex }: Source) {
  return pdf && pdfIndex !== undefined ? documentMasks.get(pdf)?.[pdfPage - 1]?.get(pdfIndex) : undefined;
}

// Map the source page into the original unrotated local box. Applying the
// current box last keeps the mask attached during moves, scales and rotations.
export function maskTransform(original: Placement, current: Box) {
  return new DOMMatrix().translate(current.x + current.width / 2, current.y + current.height / 2)
    .scale(current.width / original.width, current.height / original.height)
    .rotate(-(original.rotation ?? 0))
    .translate(-original.x - original.width / 2, -original.y - original.height / 2);
}
