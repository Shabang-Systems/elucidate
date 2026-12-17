import { labelBoundary, type MathLabel } from "./math-label";
import type { Box } from "../scene";
import { saveAsset } from "../media/assets";
import { child, num, type Parts } from "./xml";

export class Pictures {
  private assets = new Map<string,string>();
  constructor(private parts: Parts) {}
  async save(path: string, fill: Element, label?: MathLabel & Box & { lineHeight: number }) {
    const crop = child(fill,"srcRect");
    const [l,t,r,b] = ["l","t","r","b"].map(k => num(crop,k)/100000);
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
      ctx.drawImage(bitmap, -l*bitmap.width, -t*bitmap.height);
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
