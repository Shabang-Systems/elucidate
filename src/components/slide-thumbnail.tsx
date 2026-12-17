import { memo } from "react";
import { defaultCircle, defaultFrame, defaultPath, defaultText, defaultType } from "../api/style";
import { pathData } from "../api/path";
import type { Item } from "./scene";

const raster = new WeakMap<Item[], string>();

// A small navigation surface. Paint from model geometry, without loading
// embedded documents, measuring DOM text or mounting interactive children.
export const SlideThumbnail = memo(function SlideThumbnail({ page, children }: { page: Item; children: Item[] }) {
  const { x, y, width, height } = page;
  let url = raster.get(children);
  if (!url) {
    // A composited HTML canvas inside foreignObject can ignore ancestor SVG
    // transforms in WKWebView. Only the SVG image reaches the live document.
    const canvas = document.createElement("canvas");
    const scale = 288 / Math.max(width, height);
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.scale(canvas.width / width, canvas.height / height);
    for (const item of children) {
      const { content, width: w, height: h } = item;
      if (!content || item.show === false) continue;
      const paint = item.style ?? (content.kind === "text" ? defaultText : content.kind === "path" ? defaultPath :
        content.kind === "frame" ? defaultFrame : defaultCircle);
      ctx.save();
      ctx.globalAlpha = item.opacity ?? 1;
      ctx.translate(item.x - x + w / 2, item.y - y + h / 2);
      if (item.rotation) ctx.rotate(item.rotation * Math.PI / 180);
      ctx.translate(-w / 2, -h / 2);
      ctx.fillStyle = paint.fill;
      if (content.kind === "text") {
        const type = paint.typography ?? defaultType;
        const lines = content.text.split("\n");
        const step = type.size * type.lineHeight / 100;
        const slack = Math.max(0, h - step * lines.length);
        const top = type.vertical === "middle" ? slack / 2 : type.vertical === "bottom" ? slack : 0;
        ctx.font = type.size + "px sans-serif";
        ctx.textAlign = type.align;
        const left = type.align === "center" ? w / 2 : type.align === "right" ? w : 0;
        lines.forEach((line, i) => ctx.fillText(line, left, top + i * step + type.size, w));
      } else if (content.kind === "image" || content.kind === "html" || content.kind === "math" || item.pdf) {
        ctx.fillStyle = defaultCircle.fill;
        ctx.globalAlpha *= .18;
        ctx.fillRect(0, 0, w, h);
      } else {
        const path = new Path2D(content.kind === "path" ? pathData(content.nodes, content.closed, w, h) : "");
        if (content.kind === "circle") path.ellipse(w/2, h/2, w/2, h/2, 0, 0, 2*Math.PI);
        else if (content.kind !== "path") path.rect(0, 0, w, h);
        if (content.kind !== "path" || content.closed) ctx.fill(path);
        if (paint.strokeWidth) {
          ctx.strokeStyle = paint.stroke;
          ctx.lineWidth = paint.strokeWidth;
          ctx.stroke(path);
        }
      }
      ctx.restore();
    }
    url = canvas.toDataURL();
    raster.set(children, url);
    canvas.width = canvas.height = 0;
  }
  return <image href={url} x={x} y={y} width={width} height={height}
    preserveAspectRatio="none" pointerEvents="none" data-thumbnail={page.id}/>;
});
