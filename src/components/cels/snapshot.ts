import type { Box } from "../../api/scene";

// Standalone SVG images cannot inherit the editor stylesheet. Freeze the
// native HTML layout too, including list gutters, wrapping and inline runs.
const layout = [
  "display", "box-sizing", "width", "height", "margin", "padding", "overflow",
  "grid-template-columns", "grid-template-rows", "white-space", "overflow-wrap",
  "font-family", "font-size", "font-weight", "font-style", "line-height",
  "font-variant-caps", "letter-spacing", "text-align", "text-transform",
  "text-decoration-line", "tab-size", "color", "-webkit-text-stroke",
];

export async function snapshot(layer: SVGGElement, box: Box, width: number, height: number) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", [box.x, box.y, box.width, box.height].join(" "));
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  const copy = layer.cloneNode(true) as SVGGElement;
  const nodes = copy.querySelectorAll<HTMLElement | SVGElement>("*");
  layer.querySelectorAll("*").forEach((node, i) => {
    const computed = getComputedStyle(node);
    const keys = node instanceof HTMLElement ? layout : ["fill", "stroke", "stroke-width"];
    for (const key of keys) nodes[i].style.setProperty(key, computed.getPropertyValue(key));
  });
  svg.append(copy);
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await image.decode();
  // Rasterize once. Keep the pixels local to the canvas without reading them back.
  const bitmap = document.createElement("canvas");
  bitmap.width = width;
  bitmap.height = height;
  bitmap.getContext("2d")!.drawImage(image, 0, 0);
  return bitmap;
}
