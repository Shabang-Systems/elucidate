import { imageColorMatrix } from "../api/media/image-color";
import { effectGroups } from "../api/cels/flight";
import { faceSlots, fontAsset } from "../api/media/font-assets";
import { runType } from "../api/text-runs";
import { renderedFont } from "../api/media/font-family";
import { sourceMask } from "../api/media/pdf-mask-layout";
import { pageTransform, type Layout } from "../api/media/pdf-layout";
import type { Box } from "../api/scene";
import type { Item } from "../components/scene";
import { transparent, type Typography } from "../api/style";

export type Batch = {
  mode: "image" | "vector" | "snapshot" | "text";
  width: number;
  height: number;
  layers: Item[];
  bounds?: Box;
  data?: string;
};

export function pdfFontKey({ font, face }: Typography) {
  if (renderedFont(font) === "Carlito") return "Carlito/" + face;
  const asset = fontAsset(font);
  if (asset && !/^Switzer/i.test(asset.name.trim())) return asset.paths[faceSlots.indexOf(face)];
}

export function vectorOverlay({ content, style, width, height }: Item) {
  const path = content?.kind === "path" && content.nodes.length >= 2 && (content.closed || !!style?.strokeWidth);
  return (path || content?.kind === "rectangle" || (content?.kind === "circle" && !content.arc)) &&
    width > 0 && height > 0 && !style?.radius && (!style?.gradient || style.gradient.kind === "none");
}

// Keep the renderer in charge of any scene that needs a shared backdrop,
// clip hierarchy or PDF group. Independent layers can travel at source resolution.
export function pdfBatches([surface, ...items]: Item[], source?: Layout) {
  const first = items[0];
  // A single edited PDF page already renders as native objects. Intact pages
  // still need the original PDF renderer for clipping, masks and color spaces.
  if (items.some(item => item.pdf)) {
    if (!source || !first.pdf || items.some((item, i) => item.pdf &&
        (item.pdf !== first.pdf || item.pdfPage !== first.pdfPage || (i > 0 && item.pdfIndex === 0)))) return;
    if (pageTransform(source, items.slice(0, source.items.length))) return;
  }
  if (!surface || surface.kind !== "slide" || items.some(sourceMask) || items.some(({ style, frame }) =>
    frame || (style?.blend && style.blend !== "normal") || (style?.effect && style.effect !== "none"))) return;
  const { width, height } = surface;
  const batches: Batch[] = [];
  // Resolve shared masks before separating unaffected vector siblings.
  const held = items.some(item => item.reveal && item.groups?.length)
    ? effectGroups(items, {}, "held") : undefined;
  // Keep the page background under the bottom run so text is antialiased
  // against the same surface as in playback.
  if (surface.background || (surface.gradient && surface.gradient.kind !== "none")) items.unshift(surface);
  for (const item of items) {
    if (item.show === false || item.opacity === 0) continue;
    const { content, style } = item;
    const picture = content?.kind === "image" && !content.tile?.enabled && /\.(png|jpe?g)$/i.test(content.src) &&
      !style?.radius && !style?.oval && !imageColorMatrix(style) && !style?.strokeWidth && (!style?.fill || style.fill === transparent) &&
      (!style?.gradient || style.gradient.kind === "none");
    const type = style?.typography;
    const text = content?.kind === "text" && type && pdfFontKey(type) && item.width > 0 && item.height > 0 &&
      type.casing === "normal" &&
      (!style?.background || style.background === transparent) &&
      (!style?.gradient || style.gradient.kind === "none") && !content.text.includes("[[") &&
      !type.runs?.some(r => !pdfFontKey(runType(type,r)) || (r.casing && r.casing !== "normal"));
    const mode = item.reveal ? "snapshot" : text ? "text" : picture ? "image" : vectorOverlay(item) ? "vector" : "snapshot";
    const prior = batches[batches.length-1];
    const layer = { ...item, x: item.x - surface.x, y: item.y - surface.y };
    if (item.reveal && layer.groups) {
      const group = held?.get(item.id);
      layer.groups = group ? [group.id] : [];
    }
    if (mode !== "image" && mode !== "text" && prior?.mode === mode) prior.layers.push(layer);
    else batches.push({ mode, width, height, layers:[layer] });
  }
  if (batches.some(b => b.mode !== "snapshot")) return batches;
}

// PDF coordinates start at the bottom left. Images use a unit square and
// text uses its unscaled layout box. Both rotate about the final box center.
export function layerMatrix(item: Item, pageHeight: number, sourceWidth = 1, sourceHeight = 1) {
  const { width, height, rotation = 0 } = item;
  const orientation = item.content?.kind === "image" ? item.content : item.style?.typography;
  const [mx, my] = orientation?.mirror ?? [];
  const angle = -rotation * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  const w = mx ? -width : width, h = my ? -height : height;
  const [u,v,x,y] = orientation?.transpose ? [s*h,-c*h,-c*w,-s*w] : [c*w,s*w,-s*h,c*h];
  // PDF source Y points up, reversing the signed top-to-bottom displacement.
  const shear = item.content?.kind === "image" ? item.content.shear ?? 0 : 0;
  const a = u * (1 - Math.abs(shear)), b = v * (1 - Math.abs(shear));
  const d = x - shear * u, e = y - shear * v;
  return [a/sourceWidth,b/sourceWidth,d/sourceHeight,e/sourceHeight,
    item.x+(width-a-d)/2,pageHeight-item.y-(height+b+e)/2] as const;
}
