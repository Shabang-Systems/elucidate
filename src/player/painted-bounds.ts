// Canvas rows run downwards. The exported PDF image origin is bottom-left.
export function paintedBounds({data, width, height}: Pick<ImageData, "data" | "width" | "height">) {
  let left = width, right = 0, top = height, bottom = 0;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4 + 3;
    let x = 0;
    while (x < width && !data[row + x*4]) x++;
    if (x === width) continue;
    left = Math.min(x, left);
    top = Math.min(y, top);
    bottom = y+1;
    x = width;
    while (!data[row + (x-1)*4]) x--;
    right = Math.max(x, right);
  }
  if (right === 0) return;
  // Align to whole pixels at half, quarter and eighth scale. Readers that
  // round image edges independently would otherwise shift neighboring text.
  left -= left % 8;
  top -= top % 8;
  right = Math.min(width, Math.ceil(right/8)*8);
  bottom = Math.min(height, Math.ceil(bottom/8)*8);
  return { x:left, y:height-bottom, width:right-left, height:bottom-top };
}
