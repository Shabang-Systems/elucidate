import { pictureExtent, tileExtent, type TileSize } from "./tile-size";
import { restorePrime } from "./math-prime";
import { inkInsets } from "../media/math-artwork";
import { labelBoundary, type MathPreview } from "./math-label";
import type { Box, ImageCrop, ImageTile } from "../scene";
import { defaultCircle, transparent } from "../style";
import type { Artwork } from "../media/pdf";
import { applySvgOpacity } from "./svg-paint";
import { svgMask } from "./svg-geometry";
import { defaults as svgDefaults, svgViewport } from "./svg-style";
import { svgPaths } from "./svg";
import { saveAsset } from "../media/assets";
import { child, first, num, percentage, relationship, type Parts } from "./xml";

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

function pictureOpacity(blip: Element | undefined) {
  let opacity = 1;
  for (const effect of blip?.children ?? []) {
    if (effect.localName === "alphaModFix") opacity *= percentage(effect, "amt", 1);
  }
  return Math.min(1, Math.max(0, opacity));
}

// A picture fill uses the relationships of the part containing the blip.
export async function pictureLayer(fill: Element, box: Box, links: Map<string, string>,
  pictures: Pick<Pictures, "save">, mirror?: [boolean, boolean], scale = 1) {
  const blip = child(fill, "blip");
  const path = links.get(relationship(blip, "embed") ?? "") ?? links.get(relationship(first(blip, "svgBlip"), "embed") ?? "");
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
  const repeat = child(fill, "tile");
  const asset = await pictures.save(path, undefined, undefined, !!repeat);
  let tile: ImageTile | undefined;
  if (repeat && asset.extent) {
    const align = repeat.getAttribute("algn") ?? "tl";
    const flip = repeat.getAttribute("flip") ?? "none";
    const size = tileExtent(asset.extent, scale, crop);
    const axis = (horizontal: boolean, length: number, frame: number) => {
      const factor = repeat.getAttribute(horizontal ? "sx" : "sy") ?? "100000";
      const fraction = factor.endsWith("%") ? parseFloat(factor)/100 : Number(factor)/100000;
      const exact = fraction*length;
      if (!Number.isFinite(exact) || exact <= 0) throw new Error("invalid_tile_size");
      // Undo percentage rounding at integer boundaries to avoid texture seams.
      const pixel = Math.round(exact);
      const period = pixel > 0 && Math.abs(exact-pixel) <= length/200000 + 1e-5 ? pixel : exact;
      const edge = align === "ctr" ? "" : horizontal ? align.slice(-1) : align[0];
      const anchor = edge === (horizontal ? "l" : "t") ? 0 : edge === (horizontal ? "r" : "b") ? 1 : .5;
      const offset = num(repeat, horizontal ? "tx" : "ty")*scale + (frame-period)*anchor;
      return [period, offset];
    };
    const [width, x] = axis(true, size.width, box.width);
    const [height, y] = axis(false, size.height, box.height);
    tile = { enabled:true, width, height, x, y, flipX:flip.includes("x"), flipY:flip.includes("y") };
  }
  const gray = child(blip, "grayscl");
  const tone = child(blip, "lum");
  const adjustment = (key: string) => Math.max(-100, Math.min(100, percentage(tone, key) * 100));
  const brightness = adjustment("bright"), contrast = adjustment("contrast");
  return {
    ...box, opacity: pictureOpacity(blip),
    ...((gray || brightness || contrast) ? {style: {
      ...defaultCircle, fill: transparent,
      ...(gray && { grayscale: 100 }),
      ...(brightness && { brightness }),
      ...(contrast && { contrast }),
    }} : {}),
    content: { kind:"image" as const, src:asset.src, crop, ...(tile && { tile }),
      ...(mirror?.some(Boolean) && { mirror }) },
  };
}

export class Pictures {
  private assets = new Map<string, { src: string; ink?: ImageCrop; extent?: TileSize }>();
  constructor(private parts: Parts, private fonts: ReadonlyMap<string, string>) {}
  async vectors(fill: Element, box: Box, links: Map<string, string>) {
    const blip = child(fill, "blip");
    const path = links.get(relationship(first(blip, "svgBlip"), "embed") ?? "") ??
      links.get(relationship(blip, "embed") ?? "");
    if (!path?.toLowerCase().endsWith(".svg") || child(fill, "tile") ||
        first(fill, "fillRect")?.attributes.length || Array.from(blip!.children).some(n => n.localName !== "extLst" && n.localName !== "alphaModFix")) return;
    try {
      const root = await this.parts.xml(path);
      const view = root.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number);
      if (root.localName !== "svg" || view?.length !== 4 || !view.every(Number.isFinite)) return;
      const [x, y, w, h] = view;
      if (w <= 0 || h <= 0) return;
      const crop = pictureCrop(fill);
      const [l,t,r,b] = crop ?? [0,0,0,0];
      const width = w*(1-l-r), height = h*(1-t-b);
      const aspect = root.getAttribute("preserveAspectRatio") ?? "xMidYMid";
      if (aspect !== "none" && (Math.abs(box.width * height / (box.height * width) - 1) > .001)) return;
      const matrix = new DOMMatrix().scale(1 / width, 1 / height).translate(-x-l*w, -y-t*h);
      // Negative crop insets add empty margins. Do not expose artwork
      // outside the original SVG viewport in those margins.
      const clips = crop ? [svgMask("M0 0H1V1H0Z", new DOMMatrix())] : [];
      if (crop?.some(edge => edge < 0)) clips.push(svgMask(`M${x} ${y}h${w}v${h}h${-w}Z`, matrix));
      const layers: Artwork[] = [];
      // Percentage lengths use the original viewBox, even after a picture crop.
      const viewport = svgViewport(w, h);
      if (await svgPaths(root, box, matrix, layers, clips, { ...svgDefaults, viewport, fonts: this.fonts }) && layers.length &&
          applySvgOpacity(layers, 0, pictureOpacity(blip))) return layers;
    } catch {
      // A damaged optional vector part can still have a usable preview.
    }
  }

  async save(path: string, mathFill?: Element, preview?: MathPreview & Box, measure = false) {
    // Only Office Math compatibility images need a baked crop. Ordinary
    // pictures share the original bytes across all crops and keyframes.
    const crop = mathFill && pictureCrop(mathFill);
    const [l,t,r,b] = crop ?? [0,0,0,0];
    const key = JSON.stringify([path,!!mathFill,l,t,r,b,preview]);
    const cached = this.assets.get(key);
    if (cached && (!measure || cached.extent)) return cached;
    const ext = path.split(".").pop()!.toLowerCase();
    if (!["png","jpg","jpeg","gif","bmp","webp","svg"].includes(ext)) throw new Error("picture_type");
    const bytes = await this.parts.part(path).async("blob");
    let blob = bytes.slice(0,bytes.size,"image/"+(ext==="jpg"?"jpeg":ext));
    let extent: TileSize | undefined;
    if (ext === "svg") {
      // Image decoding keeps scripts disabled and isolates external references.
      const url = URL.createObjectURL(bytes.slice(0, bytes.size, "image/svg+xml"));
      const image = new Image();
      const canvas = document.createElement("canvas");
      try {
        image.src = url;
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight) throw new Error("picture_type");
        // Tile dimensions use the original CSS pixels, independent of raster resolution.
        if (measure) extent = {width: image.naturalWidth * 9525, height: image.naturalHeight * 9525};
        const longest = Math.max(image.naturalWidth, image.naturalHeight);
        // Keep source pixel boundaries aligned when a preview is scaled back down.
        const factor = Math.min(4096 / longest, 2 ** Math.max(0, Math.round(Math.log2(2048 / longest))));
        canvas.width = Math.max(1, Math.round(image.naturalWidth * factor));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * factor));
        canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
        blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(png => png ? resolve(png) : reject(new Error("picture_type"))));
      } finally {
        URL.revokeObjectURL(url);
        canvas.width = canvas.height = 0;
      }
    }
    let ink: ImageCrop | undefined;
    if (mathFill) {
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.min(4096, Math.round(bitmap.width*(1-l-r))));
      canvas.height = Math.max(1, Math.min(4096, Math.round(bitmap.height*(1-t-b))));
      const ctx = canvas.getContext("2d")!;
      const width = canvas.width/(1-l-r), height = canvas.height/(1-t-b);
      ctx.drawImage(bitmap, -l*width, -t*height, width, height);
      const original = !crop && bitmap.width === canvas.width && bitmap.height === canvas.height;
      const label = preview?.label;
      let restored = false;
      if (original && preview?.formula && label?.position !== "before") {
        const pixels = ctx.getImageData(0,0,canvas.width,canvas.height);
        const em = preview.size*canvas.width/preview.width;
        if (preview.headingBaseline === undefined) {
          restored = restorePrime(ctx, pixels, preview.formula, em, 0, preview.align);
        } else {
          // A separate heading can have its own alignment. Keep the equation
          // centered on its existing ink without moving anything above it.
          const baseline = (preview.headingBaseline-preview.y)*canvas.height/preview.height;
          const row = labelBoundary(pixels, baseline);
          if (row) restored = restorePrime(ctx, pixels, preview.formula, em, row.split, "center");
        }
      }
      if (original && preview && label) {
        const sx = canvas.width/preview.width, sy = canvas.height/preview.height;
        const origin = -preview.x*sx, em = preview.size*sx;
        const baseline = (label.baseline - preview.y)*sy;
        const above = label.position === "above";
        const edge = labelBoundary(ctx.getImageData(0,0,canvas.width,canvas.height), above ? baseline : undefined, label.position === "after");
        ctx.font = (label.bold ? "bold " : "") + em + "px " + JSON.stringify(label.font);
        const metrics = ctx.measureText(label.text);
        const start = Math.round(origin + metrics.width + .08*em);
        let x = origin, y = baseline, fits = false;
        if (edge?.middle !== undefined) {
          // Estimate the baseline from the axis shared by both delimiters.
          x = edge.split + .08*em;
          y = edge.middle + .3*preview.size*sy;
          fits = edge.labelStart - edge.split > em*.08 && Math.abs(edge.first-origin) < em*.25 &&
            Math.abs(edge.end-edge.split-metrics.width) < metrics.width*.5 && x-metrics.actualBoundingBoxLeft >= edge.split &&
            x+metrics.actualBoundingBoxRight <= canvas.width && y >= metrics.actualBoundingBoxAscent &&
            y+metrics.actualBoundingBoxDescent <= canvas.height;
        } else if (edge && above) {
          fits = origin >= 0 && origin + metrics.width <= canvas.width &&
            baseline >= metrics.actualBoundingBoxAscent && baseline + metrics.actualBoundingBoxDescent < edge.split;
        } else if (edge) {
          fits = Math.abs(edge.first-origin) < em*.2 && start >= 0 &&
            edge.split-start > em*.1 && edge.split-start < metrics.width*.8;
        }
        if (edge && fits) {
          ctx.clearRect(label.position === "after" ? edge.split : 0,0,canvas.width,above ? edge.split : canvas.height);
          if (label.position === "before") {
            const width = canvas.width-edge.split;
            ctx.drawImage(bitmap,edge.split,0,width,canvas.height,start,0,width,canvas.height);
          }
          ctx.fillStyle = label.fill;
          ctx.fillText(label.text, x, y);
        }
      }
      bitmap.close();
      ink = inkInsets(ctx.getImageData(0,0,canvas.width,canvas.height));
      if (crop || label || restored) blob = await new Promise<Blob>((resolve,reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error("crop"))));
      canvas.width = canvas.height = 0;
    }
    if (measure && !extent) extent = await pictureExtent(blob);
    const asset = { src: cached?.src ?? await saveAsset(blob), ...(ink && {ink}), extent };
    this.assets.set(key, asset);
    return asset;
  }
}
