import { saveAsset } from "../media/assets";
import { child, num, type Parts } from "./xml";

export class Pictures {
  private assets = new Map<string,string>();
  constructor(private parts: Parts) {}
  async save(path: string, fill: Element) {
    const crop = child(fill,"srcRect");
    const [l,t,r,b] = ["l","t","r","b"].map(k => num(crop,k)/100000);
    const key = JSON.stringify([path,l,t,r,b]);
    const cached = this.assets.get(key);
    if (cached) return cached;
    const ext = path.split(".").pop()!.toLowerCase();
    if (!["png","jpg","jpeg","gif","bmp","webp"].includes(ext)) throw new Error("picture_type");
    const bytes = await this.parts.part(path).async("blob");
    let blob = bytes.slice(0,bytes.size,"image/"+(ext==="jpg"?"jpeg":ext));
    if (l || t || r || b) {
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.min(4096, Math.round(bitmap.width*(1-l-r))));
      canvas.height = Math.max(1, Math.min(4096, Math.round(bitmap.height*(1-t-b))));
      canvas.getContext("2d")!.drawImage(bitmap, -l*bitmap.width, -t*bitmap.height);
      bitmap.close();
      blob = await new Promise<Blob>((resolve,reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error("crop"))));
      canvas.width = canvas.height = 0;
    }
    const src = await saveAsset(blob);
    this.assets.set(key,src);
    return src;
  }
}
