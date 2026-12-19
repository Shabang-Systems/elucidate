import { originalPdf, type PdfSources } from "./pdf-original";
import type { Item } from "../components/scene";
import { sourcePage } from "./pdf-overlay";
import type { PaintStream } from "../api/media/pdf";
import { editPageStream, type StreamEdits } from "./pdf-stream";
import { layerMatrix } from "./pdf-batches";
import type { ImageCrop } from "../api/scene";

// In PDF unit coordinates a crop maps the surviving rectangle onto the box.
function cropMatrix([left, top, right, bottom]: ImageCrop = [0,0,0,0]) {
  return new DOMMatrix().scale(1/(1-left-right), 1/(1-top-bottom)).translate(-left, -bottom);
}

function matrixCommand({a,b,c,d,e,f}: DOMMatrix) {
  const values = [a,b,c,d,e,f];
  if (values.every(n => Math.abs(n) < 1e21)) return values.map(n => n.toFixed(12)).join(" ") + " cm";
}

export async function editedSourcePage(items: Item[], sources: PdfSources) {
  const [slide, first] = items;
  if (!first?.pdf) return;
  const page = (first.pdfPage ?? 1) - 1;
  const layout = sources[page]?.layout;
  if (!layout || items.length <= layout.items.length) return;
  const original = items.slice();
  const textMove = (paint: PaintStream["text"][number]) => {
    if (!paint) return;
    const { index, inverse, em, rise } = paint;
    const item = items[index + 1], ref = layout.items[index];
    const x = slide.x + ref.x, y = slide.y + ref.y;
    const dx = item.x - x, dy = item.y - y;
    if (Math.abs(dx) + Math.abs(dy) < .001) return;
    const local = inverse.transformPoint({ x: dx, y: dy, w: 0 });
    if (!Number.isFinite(local.x + local.y)) return;
    original[index + 1] = { ...item, x, y };
    return { x: local.x, y: local.y, em, rise };
  };
  const imageCommand = (paint: PaintStream["images"][number]) => {
    if (!paint) return;
    const { index, fixed } = paint;
    const item = items[index+1], ref = layout.items[index];
    if (item.content?.kind !== "image" || ref.content.kind !== "image") return;
    const { width, height, rotation } = ref;
    const source = { ...item, width, height, rotation, x: slide.x + ref.x, y: slide.y + ref.y,
      content: { ...item.content, crop: ref.content.crop } };
    const moved = Math.abs(item.x-source.x) + Math.abs(item.y-source.y) +
      Math.abs(item.width-width) + Math.abs(item.height-height) +
      Math.abs((item.rotation ?? 0)-(rotation ?? 0)) > 1e-7;
    const crop = item.content.crop;
    if (fixed && moved) return;
    if (!moved && ![0,1,2,3].some(i => (crop?.[i] ?? 0) !== (source.content.crop?.[i] ?? 0))) return;
    // The stream already positions the full source bitmap. Undo that
    // placement, fit the new box, clip there, then position its pixels.
    const prior = new DOMMatrix([...layerMatrix(source, slide.height)]).multiply(cropMatrix(ref.content.crop));
    const box = matrixCommand(prior.inverse().multiply(new DOMMatrix([...layerMatrix(item, slide.height)])));
    const pixels = matrixCommand(cropMatrix(crop));
    if (!box || !pixels) return;
    original[index+1] = source;
    return box + (crop?.some(n => n > 0) ? " 0 0 1 1 re W n " : " ") + pixels;
  };
  const edits = (stream: PaintStream): StreamEdits | undefined => {
    const moves = stream.text.map(textMove);
    const images = stream.images.map(imageCommand);
    const forms = stream.forms.map(edits);
    const pictures = images.some(Boolean) || forms.some(Boolean);
    if (!pictures && !moves.some(Boolean)) return;
    return { moves, ...(pictures && { images, forms }) };
  };
  const patch = edits(layout.paints);
  if (!patch) return;
  // Restore only the changes represented by the commands, then recheck
  // the entire page including image bytes, paint order and effects.
  const base = sourcePage(original, sources);
  if (!base) return;
  try {
    const contents = editPageStream(await originalPdf(sources, first.pdf), page, patch);
    if (contents) return { ...base, contents: contents.bytes, forms: contents.forms };
  } catch {
    // Unsupported streams still render through the ordinary artwork exporter.
  }
}
