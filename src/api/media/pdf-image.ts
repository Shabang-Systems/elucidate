import { ImageKind, OPS, type Page } from "../../../vendor/pdfjs/pdf.min.mjs";
import type { ImageCrop } from "../scene";
import { saveAsset } from "./assets";
import type { Artwork, Graphics } from "./pdf";

type Bitmap = { width: number; height: number; bitmap?: ImageBitmap; data: Uint8Array; kind: number };
type Placement = { transform: number[]; x: number; y: number; w: number; h: number };

export async function paintImage(
  page: Page,
  items: Artwork[],
  state: Graphics,
  op: number,
  args: unknown[],
  persist: boolean,
) {
  const [source, sx, sy, positions] = args as [string | Bitmap, number, number, number[]];
  const image =
    typeof source === "string"
      ? await new Promise<Bitmap>((resolve) => {
          const objects = source.startsWith("g_") ? page.commonObjs : page.objs;
          objects.get(source, (img) => resolve(img as Bitmap));
        })
      : source;
  if (!image) return;
  const { width, height, bitmap, data } = image;
  if (width * height > 16_777_216) throw new Error("pdf_image_too_large");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  if (!persist) canvas.width = canvas.height = 0;
  else if (bitmap) ctx.drawImage(bitmap, 0, 0);
  else {
    const pixels = ctx.createImageData(width, height);
    if (image.kind === ImageKind.RGBA_32BPP) pixels.data.set(data);
    else
      for (let i = 0; i < width * height; i++) {
        if (image.kind === ImageKind.GRAYSCALE_1BPP) {
          const bit =
            data[Math.floor(i / width) * Math.ceil(width / 8) + (i % width >> 3)] & (128 >> (i % width) % 8);
          pixels.data.fill(bit ? 255 : 0, 4 * i, 4 * i + 3);
        } else for (let j = 0; j < 3; j++) pixels.data[4 * i + j] = data[i * 3 + j];
        pixels.data[i * 4 + 3] = 255;
      }
    ctx.putImageData(pixels, 0, 0);
  }
  const placements: Placement[] = [];
  if (op === OPS.paintInlineImageXObjectGroup) placements.push(...(args[1] as Placement[]));
  else if (op === OPS.paintImageXObjectRepeat) {
    for (let i = 0; i < positions.length; i += 2)
      placements.push({
        transform: [sx, 0, 0, sy, positions[i], positions[i + 1]],
        x: 0,
        y: 0,
        w: width,
        h: height,
      });
  } else placements.push({ transform: [1, 0, 0, 1, 0, 0], x: 0, y: 0, w: width, h: height });
  let asset: string | undefined;
  for (const placement of placements) {
    let raster = canvas;
    if (persist && op === OPS.paintInlineImageXObjectGroup) {
      const { x, y, w, h } = placement;
      raster = document.createElement("canvas");
      raster.width = w;
      raster.height = h;
      raster.getContext("2d")!.drawImage(canvas, x, y, w, h, 0, 0, w, h);
      asset = undefined;
    }
    asset ??= !persist
      ? ""
      : await saveAsset(
          await new Promise<Blob>((resolve, reject) =>
            raster.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("pdf_image_encoding")))),
          ),
        );
    const m = state.transform.multiply(new DOMMatrix(placement.transform));
    // PDF image space starts at the bottom left. Resolve clips there before
    // converting to the editor’s top-left crop and applying rotation.
    let left = 0, bottom = 0, right = 1, top = 1;
    if (state.clips) {
      const inverse = m.inverse();
      for (const clip of state.clips) {
        if (!("points" in clip) || !clip.rectangle) continue;
        const [a, b, c] = clip.points.map(point => inverse.transformPoint(point));
        if (Math.abs(a.x - b.x) > 1e-7 && Math.abs(a.y - b.y) > 1e-7) continue;
        if (Math.abs(b.x - c.x) > 1e-7 && Math.abs(b.y - c.y) > 1e-7) continue;
        left = Math.max(left, Math.min(a.x, c.x));
        right = Math.min(right, Math.max(a.x, c.x));
        bottom = Math.max(bottom, Math.min(a.y, c.y));
        top = Math.min(top, Math.max(a.y, c.y));
      }
    }
    if (left >= right || bottom >= top) continue;
    const edges: ImageCrop = [left, 1 - top, 1 - right, bottom];
    for (const [i, edge] of edges.entries()) if (edge < 1e-12) edges[i] = 0;
    const center = m.transformPoint({ x: (left + right) / 2, y: (top + bottom) / 2 });
    const w = Math.hypot(m.a, m.b) * (right - left), h = Math.hypot(m.c, m.d) * (top - bottom);
    if (!w || !h) continue;
    items.push({
      x: center.x - w / 2,
      y: center.y - h / 2,
      width: w,
      height: h,
      rotation: (Math.atan2(m.b, m.a) * 180) / Math.PI,
      opacity: state.alpha,
      content: {
        kind: "image", src: asset,
        crop: edges.some(Boolean) ? edges : undefined,
        mirror: m.a * m.d > m.b * m.c ? [false, true] : undefined,
      },
    });
  }
}
