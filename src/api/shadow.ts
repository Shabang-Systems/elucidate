import type { Box } from "./scene";
import type { ObjectStyle } from "./style";

export const shadowDefaults = {
  shadowX: 0, shadowY: 6, shadowScaleX: 100, shadowScaleY: 100,
  shadowSkewX: 0, shadowSkewY: 0, shadowOriginX: 50, shadowOriginY: 100, shadowRotate: false,
};

export function shadowStyle(style: ObjectStyle) {
  return { ...shadowDefaults, shadowY: (style.blur ?? 12) / 2, ...style };
}

export function shadowGeometry(style: ObjectStyle, box: Box & {rotation?: number}) {
  const { shadowX, shadowY, shadowScaleX, shadowScaleY, shadowSkewX, shadowSkewY,
    shadowOriginX, shadowOriginY, shadowRotate } = shadowStyle(style);
  const rotation = box.rotation ?? 0;
  const rad = Math.PI / 180;
  const c = Math.cos(rotation * rad), s = Math.sin(rotation * rad);
  const x = shadowRotate ? c * shadowX - s * shadowY : shadowX;
  const y = shadowRotate ? s * shadowX + c * shadowY : shadowY;
  if (shadowScaleX === 100 && shadowScaleY === 100 && !shadowSkewX && !shadowSkewY) return { x, y, transform: `translate(${x} ${y})` };

  // The source is already rotated. Work in the object's axes for a local
  // shadow, or in the enclosing page-aligned rectangle for a fixed one.
  const width = shadowRotate ? box.width : Math.abs(c)*box.width + Math.abs(s)*box.height;
  const height = shadowRotate ? box.height : Math.abs(s)*box.width + Math.abs(c)*box.height;
  const cx = box.x + box.width/2, cy = box.y + box.height/2;
  const px = cx + (shadowOriginX/100 - .5)*width, py = cy + (shadowOriginY/100 - .5)*height;
  const kx = Math.tan(shadowSkewX * rad), ky = Math.tan(shadowSkewY * rad);
  const matrix = `matrix(${shadowScaleX/100} ${ky} ${kx} ${shadowScaleY/100} ${px} ${py}) translate(${-px} ${-py})`;
  const transform = shadowRotate && rotation
    ? `rotate(${rotation} ${cx} ${cy}) ${matrix} rotate(${-rotation} ${cx} ${cy})` : matrix;
  return { x, y, transform: `translate(${x} ${y}) ${transform}` };
}
