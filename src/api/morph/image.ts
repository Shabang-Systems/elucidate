import type { Box, ImageCrop } from "../scene";
import { mix } from "./contour";

// Interpolate the visible frame and the underlying picture in slide units.
// Linear changes to inset percentages alone produce a nonlinear zoom.
function cropAxis(size: number, start: number, end: number, nextSize: number, nextStart: number, nextEnd: number, t: number) {
  const a = size / (1 - start - end);
  const b = nextSize / (1 - nextStart - nextEnd);
  const unit = mix(a, b, t);
  return [mix(start*a, nextStart*b, t)/unit, mix(end*a, nextEnd*b, t)/unit];
}

export function mixCrop(from: Box, to: Box, t: number, a: ImageCrop = [0,0,0,0], b: ImageCrop = [0,0,0,0], transpose = false): ImageCrop {
  if (transpose) {
    from = { ...from, width: from.height, height: from.width };
    to = { ...to, width: to.height, height: to.width };
  }
  const [left,right] = cropAxis(from.width,a[0],a[2],to.width,b[0],b[2],t);
  const [top,bottom] = cropAxis(from.height,a[1],a[3],to.height,b[1],b[3],t);
  return [left,top,right,bottom];
}
