import { inkInsets } from "../media/math-artwork";
import { labelBoundary, type MathLabel } from "./math-label";
import type { Box, ImageCrop } from "../scene";
import { saveAsset } from "../media/assets";
import { child, first, num, relationship, type Parts } from "./xml";

function insets(rect: Element): ImageCrop {
  const edges = ["l","t","r","b"].map(key => {
    const value = rect.getAttribute(key);
    return value?.endsWith("%") ? parseFloat(value)/100 : num(rect,key)/100000;
  }) as ImageCrop;
  if (!edges.every(Number.isFinite) || edges[0]+edges[2] >= 1 || edges[1]+edges[3] >= 1) throw new Error("invalid_image_crop");
  return edges;
}

export function pictureCrop(fill: Element): ImageCrop | undefined {
  const rect = child(fill, "srcRect");
  const edges = rect && insets(rect);
  return edges?.some(Boolean) ? edges : undefined;
}

// The destination rectangle stretches the already cropped source. Keep
// inset edges in the box and convert overhang to additional source crop.
function pictureAxis(origin: number, size: number, start: number, end: number, near: number, far: number) {
  const ratio = (1 - start - end) / (1 - near - far);
  return {
    origin: origin + size * Math.max(0, near),
    size: size * (1 - Math.max(0, near) - Math.max(0, far)),
    start: start - ratio * Math.min(0, near),
    end: end - ratio * Math.min(0, far),
  };
}

// A picture fill uses the relationships of the part containing the blip.
export async function pictureLayer(fill: Element, box: Box, links: Map<string, string>,
  pictures: Pick<Pictures, "save">, mirror?: [boolean, boolean]) {
  const blip = child(fill, "blip");
  const path = links.get(relationship(blip, "embed") ?? "");
  if (!path) return;
  let crop = pictureCrop(fill);
  const target = child(child(fill, "stretch"), "fillRect");
  if (target) {
    const [l,t,r,b] = insets(target);
    const [left,top,right,bottom] = crop ?? [0,0,0,0];
    const x = pictureAxis(box.x, box.width, left, right, l, r);
    const y = pictureAxis(box.y, box.height, top, bottom, t, b);
    if (x.size <= 0 || y.size <= 0) return;
    box = { x:x.origin, y:y.origin, width:x.size, height:y.size };
    if (crop || x.start || y.start || x.end || y.end) crop = [x.start,y.start,x.end,y.end];
  }
  return {
    ...box, opacity: num(first(blip, "alphaModFix"), "amt", 100000)/100000,
    content: { kind:"image" as const, src:(await pictures.save(path)).src, crop,
      ...(mirror?.some(Boolean) && { mirror }) },
  };
}

export class Pictures {
  private assets = new Map<string, { src: string; ink?: ImageCrop }>();
  constructor(private parts: Parts) {}
  async save(path: string, mathFill?: Element, label?: MathLabel & Box) {
    // Only Office Math compatibility images need a baked crop. Ordinary
    // pictures share the original bytes across all crops and keyframes.
    const crop = mathFill && pictureCrop(mathFill);
    const [l,t,r,b] = crop ?? [0,0,0,0];
    const key = JSON.stringify([path,!!mathFill,l,t,r,b,label]);
    const cached = this.assets.get(key);
    if (cached) return cached;
    const ext = path.split(".").pop()!.toLowerCase();
    if (!["png","jpg","jpeg","gif","bmp","webp"].includes(ext)) throw new Error("picture_type");
    const bytes = await this.parts.part(path).async("blob");
    let blob = bytes.slice(0,bytes.size,"image/"+(ext==="jpg"?"jpeg":ext));
    let ink: ImageCrop | undefined;
    if (mathFill) {
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.min(4096, Math.round(bitmap.width*(1-l-r))));
      canvas.height = Math.max(1, Math.min(4096, Math.round(bitmap.height*(1-t-b))));
      const ctx = canvas.getContext("2d")!;
      const width = canvas.width/(1-l-r), height = canvas.height/(1-t-b);
      ctx.drawImage(bitmap, -l*width, -t*height, width, height);
      if (label && bitmap.width === canvas.width && bitmap.height === canvas.height && !l && !t) {
        const sx = canvas.width/label.width, sy = canvas.height/label.height;
        const origin = -label.x*sx, em = label.size*sx;
        const baseline = (label.baseline - label.y)*sy;
        const edge = labelBoundary(ctx.getImageData(0,0,canvas.width,canvas.height), label.above ? baseline : undefined);
        ctx.font = (label.bold ? "bold " : "") + em + "px " + JSON.stringify(label.font);
        const metrics = ctx.measureText(label.text);
        const start = Math.round(origin + metrics.width + .08*em);
        const fits = edge && (label.above
          ? origin >= 0 && origin + metrics.width <= canvas.width &&
            baseline >= metrics.actualBoundingBoxAscent && baseline + metrics.actualBoundingBoxDescent < edge.split
          : Math.abs(edge.first-origin) < em*.2 && start >= 0 &&
            edge.split-start > em*.1 && edge.split-start < metrics.width*.8);
        if (edge && fits) {
          ctx.clearRect(0,0,canvas.width,label.above ? edge.split : canvas.height);
          if (!label.above) {
            const width = canvas.width-edge.split;
            ctx.drawImage(bitmap,edge.split,0,width,canvas.height,start,0,width,canvas.height);
          }
          ctx.fillStyle = label.fill;
          ctx.fillText(label.text, origin, baseline);
        }
      }
      bitmap.close();
      ink = inkInsets(ctx.getImageData(0,0,canvas.width,canvas.height));
      if (crop || label) blob = await new Promise<Blob>((resolve,reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error("crop"))));
      canvas.width = canvas.height = 0;
    }
    const asset = { src: await saveAsset(blob), ...(ink && {ink}) };
    this.assets.set(key, asset);
    return asset;
  }
}
