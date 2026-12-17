import { labelBoundary, type MathLabel } from "./math-label";
import type { Box, ImageCrop } from "../scene";
import { saveAsset } from "../media/assets";
import { child, num, type Parts } from "./xml";

export function pictureCrop(fill: Element): ImageCrop | undefined {
  const rect = child(fill, "srcRect");
  if (!rect) return;
  const edges = ["l", "t", "r", "b"].map(key => num(rect, key)/100000) as ImageCrop;
  if (edges[0]+edges[2] >= 1 || edges[1]+edges[3] >= 1) throw new Error("invalid_image_crop");
  return edges.some(Boolean) ? edges : undefined;
}

export class Pictures {
  private assets = new Map<string,string>();
  constructor(private parts: Parts) {}
  async save(path: string, mathFill?: Element, label?: MathLabel & Box & { lineHeight: number }) {
    // Only Office Math compatibility images need a baked crop. Ordinary
    // pictures share the original bytes across all crops and keyframes.
    const crop = mathFill && pictureCrop(mathFill);
    const [l,t,r,b] = crop ?? [0,0,0,0];
    const key = JSON.stringify([path,l,t,r,b,label]);
    const cached = this.assets.get(key);
    if (cached) return cached;
    const ext = path.split(".").pop()!.toLowerCase();
    if (!["png","jpg","jpeg","gif","bmp","webp"].includes(ext)) throw new Error("picture_type");
    const bytes = await this.parts.part(path).async("blob");
    let blob = bytes.slice(0,bytes.size,"image/"+(ext==="jpg"?"jpeg":ext));
    if (l || t || r || b || label) {
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.min(4096, Math.round(bitmap.width*(1-l-r))));
      canvas.height = Math.max(1, Math.min(4096, Math.round(bitmap.height*(1-t-b))));
      const ctx = canvas.getContext("2d")!;
      const width = canvas.width/(1-l-r), height = canvas.height/(1-t-b);
      ctx.drawImage(bitmap, -l*width, -t*height, width, height);
      if (label && bitmap.width === canvas.width && bitmap.height === canvas.height && !l && !t) {
        const edge = labelBoundary(ctx.getImageData(0,0,canvas.width,canvas.height));
        const sx = canvas.width/label.width, sy = canvas.height/label.height;
        const origin = -label.x*sx, em = label.size*sx;
        ctx.font = em + "px " + JSON.stringify(label.font);
        const advance = ctx.measureText(label.text).width;
        const start = Math.round(origin + advance + .08*em);
        // Leave the cache alone if the label fits or the gap is ambiguous.
        if (edge && Math.abs(edge.first-origin) < em*.2 && start >= 0 &&
            edge.split-start > em*.1 && edge.split-start < advance*.8) {
          const width = canvas.width-edge.split;
          ctx.clearRect(0,0,canvas.width,canvas.height);
          ctx.drawImage(bitmap,edge.split,0,width,canvas.height,start,0,width,canvas.height);
          ctx.fillStyle = label.fill;
          ctx.fillText(label.text, origin, (label.lineHeight/2 - label.y + .35*label.size)*sy);
        }
      }
      bitmap.close();
      blob = await new Promise<Blob>((resolve,reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error("crop"))));
      canvas.width = canvas.height = 0;
    }
    const src = await saveAsset(blob);
    this.assets.set(key,src);
    return src;
  }
}
