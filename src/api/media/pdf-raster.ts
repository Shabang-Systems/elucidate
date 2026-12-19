import { readAsset, saveAsset } from "./assets";
import type { Layout } from "./pdf-layout";

// A reopened PDF has no record of the random asset names assigned at import.
// Compare decoded pixels once per candidate, independent of PNG compression.
export type Raster = { pixels: string; matches: Set<string>; checks: Map<string, Promise<void>> };

async function pixelKey(canvas: HTMLCanvasElement) {
  const { width, height } = canvas;
  const { data } = canvas.getContext("2d")!.getImageData(0, 0, width, height);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return width + "x" + height + ":" + String.fromCharCode(...new Uint8Array(digest));
}

export async function rasterSource(canvas: HTMLCanvasElement, persist: boolean): Promise<{ src: string; raster?: Raster }> {
  if (!persist) {
    if (!crypto.subtle) return { src: "" };
    return { src: "", raster: { pixels: await pixelKey(canvas), matches: new Set(), checks: new Map() } };
  }
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("pdf_image_encoding"))));
  return { src: await saveAsset(blob) };
}

export async function verifyRasters(layout: Layout, candidates: [number, string][]) {
  for (const [index, src] of candidates) {
    const raster = layout.items[index]?.raster;
    if (!raster || !src) continue;
    let check = raster.checks.get(src);
    if (!check) {
      check = readAsset(src).then(async blob => {
        if (blob.type !== "image/png") return;
        const image = await createImageBitmap(blob);
        const canvas = document.createElement("canvas");
        try {
          canvas.width = image.width;
          canvas.height = image.height;
          canvas.getContext("2d")!.drawImage(image, 0, 0);
          if (await pixelKey(canvas) === raster.pixels) raster.matches.add(src);
        } finally {
          image.close();
          canvas.width = canvas.height = 0;
        }
      }).catch(() => { raster.checks.delete(src); });
      raster.checks.set(src, check);
    }
    await check;
  }
}
