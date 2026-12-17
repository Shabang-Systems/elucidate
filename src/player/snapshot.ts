import { paintedBounds } from "./painted-bounds";
import type { Box } from "../api/scene";
import { fontFiles } from "../api/media/document-fonts";
import officeFonts from "../carlito.css?inline";
import { htmlSource } from "../components/media/html";
import { dataUrl } from "../api/media/assets";

const serializer = new XMLSerializer();

// Data URLs preserve canvas readback for SVG foreignObjects in WebKit.
// Convert the sandboxed frame separately so viewport units stay local.
async function raster(svg: SVGSVGElement, width: number, height: number, bounds?: Box) {
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(serializer.serializeToString(svg));
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0);
  if (bounds) {
    const source = ctx.getImageData(0,0,width,height);
    const area = paintedBounds(source);
    if (!area) {
      canvas.width = canvas.height = 0;
      return "";
    }
    const sx = bounds.width/width, sy = bounds.height/height;
    bounds.x = area.x*sx;
    bounds.y = area.y*sy;
    bounds.width = area.width*sx;
    bounds.height = area.height*sy;
    canvas.width = area.width;
    canvas.height = area.height;
    ctx.putImageData(source,-area.x,area.y+area.height-height);
  }
  const pixels = canvas.toDataURL("image/png");
  canvas.width = canvas.height = 0;
  return pixels;
}

export async function snapshot(original: SVGSVGElement, width: number, height: number, images?: Map<string,string>, bounds?: Box) {
  const svg = original.cloneNode(true) as SVGSVGElement;
  const families = new Set<string>();
  const source = original.querySelectorAll<HTMLElement | SVGElement>("*");
  const copies = svg.querySelectorAll<HTMLElement | SVGElement>("*");
  for (const [i, node] of source.entries()) {
    const copy = copies[i];
    if (node instanceof HTMLIFrameElement) {
      const box = node.closest("foreignObject")!;
      const w = box.width.baseVal.value, h = box.height.baseVal.value;
      const art = document.createElementNS(svg.namespaceURI!, "svg") as SVGSVGElement;
      const body = box.cloneNode(false) as SVGForeignObjectElement;
      const page = document.createElement("div");
      page.style.cssText = "height:100%;overflow:hidden;font:16px Arial,sans-serif";
      const template = document.createElement("template");
      template.innerHTML = htmlSource.get(node) ?? "";
      page.append(template.content);
      body.append(page);
      art.append(body);
      const image = document.createElementNS(svg.namespaceURI!, "image");
      image.setAttribute("href", await raster(art, Math.ceil(w), Math.ceil(h)));
      image.setAttribute("width", String(w));
      image.setAttribute("height", String(h));
      copy.parentElement!.replaceWith(image);
    } else if (node instanceof SVGImageElement) {
      const href = node.href.baseVal;
      if (images && href.startsWith("blob:")) {
        let url = images.get(href);
        if (!url) {
          const image = new Image();
          image.src = href;
          await image.decode();
          const ratio = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
          canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
          url = canvas.toDataURL();
          canvas.width = canvas.height = 0;
          images.set(href, url);
        }
        copy.setAttribute("href", url);
      } else if (href.startsWith("blob:")) copy.setAttribute("href", await dataUrl(await (await fetch(href)).blob()));
    } else if (node instanceof HTMLElement) {
      const style = getComputedStyle(node);
      if (!node.closest('foreignObject[opacity="0"]')) {
        for (const name of style.fontFamily.split(",")) families.add(name.trim().replace(/^["']|["']$/g, ""));
      }
      for (const field of ["display","box-sizing","white-space","overflow-wrap","overflow","width","height","font-family","font-size","line-height","color","text-align"]) {
        copy.style.setProperty(field, style.getPropertyValue(field));
      }
    } else if (node.matches(".fill-slide,.fill-circle,.font-presentation")) {
      const style = getComputedStyle(node);
      if (!node.style.fill.startsWith("url(")) copy.style.fill = style.fill;
      copy.style.fontFamily = style.fontFamily;
    }
  }
  const rules = families.has("Carlito") ? [officeFonts] : [];
  for (const face of document.fonts) {
    if (!families.has(face.family)) continue;
    const file = fontFiles.get(face);
    if (!file) continue;
    const url = typeof file === "string" ? file : await dataUrl(file);
    rules.push(`@font-face{font-family:"${CSS.escape(face.family)}";src:url("${url}")}`);
  }
  if (rules.length) {
    const fonts = document.createElementNS(svg.namespaceURI!,"style");
    fonts.textContent = rules.join("\n");
    svg.prepend(fonts);
  }
  svg.removeAttribute("class");
  return raster(svg, Math.max(1,width), Math.max(1,height), bounds);
}
