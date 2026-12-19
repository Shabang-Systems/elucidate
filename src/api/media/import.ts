import type { Box, Content, Point } from "../scene";
import type { ObjectStyle } from "../style";
import { saveAsset } from "./assets";

export type PdfImport = {
  type: "importPdf";
  src: string;
  pages: {
    id: string;
    pointer: Point;
    items: Array<
      Box & {
        id: string;
        content: Content;
        style?: ObjectStyle;
        rotation?: number;
        opacity?: number;
      }
    >;
  }[];
};

export async function importFile(file: File, center: Point) {
  if (!file.size || file.size > 64 * 1024 * 1024) throw new Error("asset_size");
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    const { decodePdf } = await import("./pdf");
    const { src, layouts } = await decodePdf(file);
    let top = center.y;
    const pages = layouts.map(({ width, height, items }, index) => {
      const scale = Math.min(1440 / width, 864 / height);
      const x = center.x - (width * scale) / 2,
        y = index ? top : center.y - (height * scale) / 2;
      top = y + height * scale + 48;
      return {
        id: crypto.randomUUID(),
        pointer: { x: center.x, y: y + (height * scale) / 2 },
        items: items.map((item) => {
          const style = item.style && {
            ...item.style,
            strokeWidth: Math.min(100, item.style.strokeWidth * scale),
          };
          if (style?.typography)
            style.typography = {
              ...style.typography,
              size: Math.min(1024, Math.max(1, style.typography.size * scale)),
            };
          const content = item.content;
          const tile = content.kind === "image" && content.tile;
          return {
            ...item,
            content: content.kind === "image" && tile ? { ...content, tile: {
              ...tile, x: tile.x * scale, y: tile.y * scale, width: tile.width * scale, height: tile.height * scale,
            } } : content,
            id: crypto.randomUUID(),
            style,
            x: x + item.x * scale,
            y: y + item.y * scale,
            width: item.width * scale,
            height: item.height * scale,
          };
        }),
      };
    });
    return { type: "importPdf", src, pages } satisfies PdfImport;
  }

  if (!/^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(file.type)) throw new Error("unsupported_image");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1440 / image.naturalWidth, 864 / image.naturalHeight);
    const width = image.naturalWidth * scale,
      height = image.naturalHeight * scale;
    return {
      type: "addObject" as const,
      id: crypto.randomUUID(),
      width,
      height,
      pointer: center,
      origin: { x: center.x - width / 2, y: center.y - height / 2 },
      content: { kind: "image" as const, src: await saveAsset(file) },
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
