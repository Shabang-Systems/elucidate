import { ImageKind, OPS, type Page } from "../../../vendor/pdfjs/pdf.min.mjs";
import { clipGeometry, imageClip } from "./pdf-image-clip";
import { rasterSource } from "./pdf-raster";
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
  if (bitmap) ctx.drawImage(bitmap, 0, 0);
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
  let asset: Awaited<ReturnType<typeof rasterSource>> | undefined;
  for (const placement of placements) {
    const m = state.transform.multiply(new DOMMatrix(placement.transform));
    if (!m.is2D || m.a * m.d === m.b * m.c) continue;
    const inverse = m.inverse();
    const visible = imageClip(inverse, state.clips ?? []);
    if (!visible) continue;
    const { left, bottom, right, top, edges, masks } = visible;
    // Each placement keeps its own vector clips. Only atlas entries
    // require extracting a separate bitmap from the decoded source.
    const separate = op === OPS.paintInlineImageXObjectGroup;
    let sourceImage = separate ? undefined : asset;
    if (!sourceImage) {
      let raster = canvas;
      if (separate) {
        const { x, y, w, h } = placement;
        raster = document.createElement("canvas");
        raster.width = w;
        raster.height = h;
        const target = raster.getContext("2d")!;
        target.drawImage(canvas, x, y, w, h, 0, 0, w, h);
      }
      sourceImage = await rasterSource(raster, persist);
      if (!separate) asset = sourceImage;
      else raster.width = raster.height = 0;
    }
    const center = m.transformPoint({ x: (left + right) / 2, y: (top + bottom) / 2 });
    // Project the second image axis onto the first. The horizontal displacement
    // belongs inside the rotated selection box and precedes any vertical flip.
    const axis = Math.hypot(m.a, m.b);
    const det = m.a * m.d - m.b * m.c;
    const shift = -(m.a * m.c + m.b * m.d) / axis * (top - bottom);
    const w = axis * (right - left) + Math.abs(shift), h = Math.abs(det) / axis * (top - bottom);
    if (!w || !h) continue;
    const box = { x: center.x - w / 2, y: center.y - h / 2, width: w, height: h };
    items.push({
      ...box,
      ...(masks.length && { clipMasks: masks.map(mask => ({ ...box, ...clipGeometry(mask) })) }),
      rotation: (Math.atan2(m.b, m.a) * 180) / Math.PI,
      opacity: state.alpha,
      ...(sourceImage.raster && { raster: sourceImage.raster }),
      content: {
        kind: "image", src: sourceImage.src,
        crop: edges.some(Boolean) ? edges : undefined,
        ...(Math.abs(shift) > w * 1e-9 && { shear: shift / w }),
        mirror: det > 0 ? [false, true] : undefined,
      },
    });
  }
  canvas.width = canvas.height = 0;
}
