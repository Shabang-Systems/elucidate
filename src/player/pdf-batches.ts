import type { Box } from "../api/scene";
import type { Item } from "../components/scene";
import { transparent } from "../api/style";
import { vectorOverlay, type Overlay } from "./pdf-overlay";

export type Batch = Overlay & { bounds?: Box; mode: "image" | "vector" | "snapshot" | "text" };

// Keep the renderer in charge of any scene that needs a shared backdrop,
// clip hierarchy or PDF group. Independent layers can travel at source resolution.
export function pdfBatches([surface, ...items]: Item[]) {
  if (!surface || surface.kind !== "slide" || items.some(({ style, frame, pdf }) =>
    frame || pdf || (style?.blend && style.blend !== "normal") || (style?.effect && style.effect !== "none"))) return;
  const { width, height } = surface;
  const batches: Batch[] = [];
  // Keep the page background under the bottom run so text is antialiased
  // against the same surface as in playback.
  if (surface.background || (surface.gradient && surface.gradient.kind !== "none")) items.unshift(surface);
  for (const item of items) {
    if (item.show === false || item.opacity === 0) continue;
    const { content, style } = item;
    const picture = content?.kind === "image" && /\.(png|jpe?g)$/i.test(content.src) &&
      !style?.radius && !style?.strokeWidth && (!style?.fill || style.fill === transparent) &&
      (!style?.gradient || style.gradient.kind === "none");
    const type = style?.typography;
    const text = content?.kind === "text" && type?.font === "Carlito" && !item.rotation &&
      !type.mirror?.some(Boolean) && !type.transpose && type.casing === "normal" &&
      !type.underline && !type.strikethrough && !style?.strokeWidth && (!style?.background || style.background === transparent) &&
      (!style?.gradient || style.gradient.kind === "none") && !content.text.includes("[[") &&
      !type.runs?.some(r => r.underline || r.strikethrough || (r.font && r.font !== type.font));
    const mode = text ? "text" : picture ? "image" : vectorOverlay(item) ? "vector" : "snapshot";
    const prior = batches[batches.length-1];
    const layer = { ...item, x: item.x - surface.x, y: item.y - surface.y };
    if (mode !== "image" && mode !== "text" && prior?.mode === mode) prior.layers.push(layer);
    else batches.push({ mode, matrix:[1,0,0,1,0,0], width, height, layers:[layer] });
  }
  if (batches.some(b => b.mode !== "snapshot")) return batches;
}

// The image stream has a bottom-left origin. Orient the unit square first,
// then map the cropped source into it, including any off-image margins.
export function pictureMatrix(item: Item, pageHeight: number) {
  if (item.content?.kind !== "image") throw new Error("invalid_picture");
  const { width, height, rotation = 0 } = item;
  const [mx, my] = item.content.mirror ?? [];
  const angle = -rotation * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  const w = mx ? -width : width, h = my ? -height : height;
  const [a,b,d,e] = item.content.transpose ? [s*h,-c*h,-c*w,-s*w] : [c*w,s*w,-s*h,c*h];
  return [a,b,d,e,item.x+(width-a-d)/2,pageHeight-item.y-(height+b+e)/2] as const;
}
