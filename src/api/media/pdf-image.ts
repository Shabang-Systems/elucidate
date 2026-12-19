import { ImageKind, OPS, type Page } from "../../../vendor/pdfjs/pdf.min.mjs";
import { clipGeometry, imageClip } from "./pdf-image-clip";
import { paintResource } from "./pdf-shading";
import { rasterSource } from "./pdf-raster";
import type { Artwork, Graphics } from "./pdf";

type Bitmap = { width: number; height: number; bitmap?: ImageBitmap; data: Uint8Array; kind: number };
type Placement = { transform: number[]; x: number; y: number; w: number; h: number };

export type ImagePaint = { index: number; fixed: boolean } | null;
export type ImageSources = WeakMap<Bitmap, Awaited<ReturnType<typeof rasterSource>>>;

function bitmapCanvas(image: Bitmap) {
  const { width, height, bitmap, data } = image;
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
  return canvas;
}

export async function paintImage(
  page: Page,
  items: Artwork[],
  state: Graphics,
  op: number,
  args: unknown[],
  persist: boolean,
  sources: ImageSources,
  paints?: ImagePaint[],
) {
  const [source, sx, sy, positions] = args as [string | Bitmap, number, number, number[]];
  const image = await paintResource(page, source) as Bitmap | undefined;
  if (!image) return;
  const { width, height } = image;
  if (width * height > 16_777_216) throw new Error("pdf_image_too_large");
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
  // PDF.js can emit a separate paint operator for every use of one image.
  // Share decoded resources within this document, never by page-local name.
  let atlas: HTMLCanvasElement | undefined;
  for (const placement of placements) {
    // Keep a slot even for an invisible use of a shared image. A source
    // clip or mask must move with the artwork, so only reframe it in place.
    paints?.push(null);
    const m = state.transform.multiply(new DOMMatrix(placement.transform));
    if (!m.is2D || m.a * m.d === m.b * m.c) continue;
    const inverse = m.inverse();
    const clips = state.clips ?? [];
    const original = imageClip(inverse, clips, false);
    if (!original) continue;
    // Retain the original placement for decks saved with vector masks.
    // A disjoint path still owns its paint index in those decks.
    const visible = original.masks.some(c => "points" in c && !c.rectangle)
      ? imageClip(inverse, clips) ?? original : original;
    const pathCrop = visible.masks.length !== original.masks.length;
    // Each placement keeps its own vector clips. Only atlas entries
    // require extracting a separate bitmap from the decoded source.
    const separate = op === OPS.paintInlineImageXObjectGroup;
    let sourceImage = separate ? undefined : sources.get(image);
    if (!sourceImage) {
      let raster: HTMLCanvasElement;
      if (separate) {
        const { x, y, w, h } = placement;
        raster = document.createElement("canvas");
        raster.width = w;
        raster.height = h;
        const target = raster.getContext("2d")!;
        atlas ??= bitmapCanvas(image);
        target.drawImage(atlas, x, y, w, h, 0, 0, w, h);
      } else raster = bitmapCanvas(image);
      try {
        sourceImage = await rasterSource(raster, persist);
        if (!separate) sources.set(image, sourceImage);
      } finally {
        raster.width = raster.height = 0;
      }
    }
    const axis = Math.hypot(m.a, m.b);
    const det = m.a * m.d - m.b * m.c;
    const placementBox = ({ left, bottom, right, top, masks }: typeof visible) => {
      const center = m.transformPoint({ x: (left + right) / 2, y: (top + bottom) / 2 });
      // Project the second image axis onto the first before any vertical flip.
      const shift = -(m.a * m.c + m.b * m.d) / axis * (top - bottom);
      const width = axis * (right - left) + Math.abs(shift), height = Math.abs(det) / axis * (top - bottom);
      const box = { x: center.x - width / 2, y: center.y - height / 2, width, height,
        rotation: (Math.atan2(m.b, m.a) * 180) / Math.PI };
      return { original: box, shift, masks: masks.map(mask => ({ ...box, ...clipGeometry(mask) })) };
    };
    const { original: box, shift, masks } = placementBox(visible);
    if (!box.width || !box.height) continue;
    if (paints) paints[paints.length - 1] = { index: items.length, fixed: !!(clips.length || state.mask) };
    items.push({
      ...box,
      ...(pathCrop && { beforeCrop: placementBox(original) }),
      ...(masks.length && { clipMasks: masks }),
      opacity: state.alpha,
      ...(sourceImage.raster && { raster: sourceImage.raster }),
      content: {
        kind: "image", src: sourceImage.src,
        crop: visible.edges.some(Boolean) ? visible.edges : undefined,
        ...(pathCrop && { pathCrop }),
        ...(Math.abs(shift) > box.width * 1e-9 && { shear: shift / box.width }),
        mirror: det > 0 ? [false, true] : undefined,
      },
    });
  }
  if (atlas) atlas.width = atlas.height = 0;
}
