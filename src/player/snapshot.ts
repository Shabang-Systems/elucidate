import officeFonts from "../carlito.css?inline";
import { htmlSource } from "../components/media/html";
import { dataUrl } from "../api/media/assets";

const serializer = new XMLSerializer();

// Data URLs preserve canvas readback for SVG foreignObjects in WebKit.
// Convert the sandboxed frame separately so viewport units stay local.
async function raster(svg: SVGSVGElement, width: number, height: number) {
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(serializer.serializeToString(svg));
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(image, 0, 0);
  const pixels = canvas.toDataURL("image/png");
  canvas.width = canvas.height = 0;
  return pixels;
}

export async function snapshot(original: SVGSVGElement, width: number, height: number) {
  const svg = original.cloneNode(true) as SVGSVGElement;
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
      if (href.startsWith("blob:")) copy.setAttribute("href", await dataUrl(await (await fetch(href)).blob()));
    } else if (node instanceof HTMLElement) {
      const style = getComputedStyle(node);
      for (const field of ["display","box-sizing","white-space","overflow-wrap","overflow","width","height","font-family","font-size","line-height","color","text-align"]) {
        copy.style.setProperty(field, style.getPropertyValue(field));
      }
    } else if (node.matches(".fill-slide,.fill-circle,.font-presentation")) {
      const style = getComputedStyle(node);
      if (!node.style.fill.startsWith("url(")) copy.style.fill = style.fill;
      copy.style.fontFamily = style.fontFamily;
    }
  }
  if (svg.querySelector('[style*="Carlito"]')) {
    const fonts = document.createElementNS(svg.namespaceURI!,"style");
    fonts.textContent = officeFonts;
    svg.prepend(fonts);
  }
  svg.removeAttribute("class");
  return raster(svg, Math.max(1,width), Math.max(1,height));
}
