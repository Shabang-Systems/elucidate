import type { Box, ImageCrop } from "../scene";

export type TileSize = Pick<Box, "width" | "height">;

// The physical size of a picture comes from the media itself. In particular,
// blipFill.dpi can change without changing the size of a repeated picture.
export async function pictureExtent(blob: Blob): Promise<TileSize> {
  const bitmap = await createImageBitmap(blob);
  const { width, height } = bitmap;
  bitmap.close();
  const data = new DataView(await blob.slice(0, 65536).arrayBuffer());
  let x = 0, y = 0;
  if (blob.type === "image/png") {
    for (let pos = 8; pos + 21 <= data.byteLength;) {
      const length = data.getUint32(pos);
      const type = data.getUint32(pos+4);
      if (type === 0x49444154) break; // IDAT
      if (type === 0x70485973 && length === 9 && data.getUint8(pos+16) === 1) {
        x = Math.round(data.getUint32(pos+8)*.0254);
        y = Math.round(data.getUint32(pos+12)*.0254);
        break;
      }
      pos += 12 + length;
    }
  } else if (blob.type === "image/jpeg" && data.byteLength >= 18 && data.getUint32(6) === 0x4a464946) {
    const unit = data.getUint8(13);
    const factor = unit === 1 ? 1 : unit === 2 ? 2.54 : 0;
    x = Math.round(data.getUint16(14)*factor);
    y = Math.round(data.getUint16(16)*factor);
  }
  return { width: width*914400/(x || 144), height: height*914400/(y || 144) };
}

// Import multiplies this visible footprint by the tile percentages.
// Export divides by it, preserving the source image and its crop.
export function tileExtent(size: TileSize, scale: number, [l,t,r,b]: ImageCrop = [0,0,0,0]) {
  return { width:size.width*scale*(1-l-r), height:size.height*scale*(1-t-b) };
}
