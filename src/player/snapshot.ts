import { projectedStyles } from "../api/morph/html";
import { paintedBounds } from "./painted-bounds";
import type { Box } from "../api/scene";
import { fontFiles } from "../api/media/font-assets";
import carlitoFonts from "../carlito.css?inline";
import { htmlSource, sandboxHead } from "../components/media/html-source";
import { dataUrl } from "../api/media/assets";

const serializer = new XMLSerializer();

// Data URLs preserve canvas readback for SVG foreignObjects in WebKit.
// Convert the sandboxed frame separately so viewport units stay local.
function svgUrl(svg: SVGSVGElement, width: number, height: number) {
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(serializer.serializeToString(svg));
}

async function decode(svg: SVGSVGElement, width: number, height: number) {
  const image = new Image();
  image.src = svgUrl(svg, width, height);
  await image.decode();
  return image;
}

export async function snapshot(original: SVGSVGElement, width: number, height: number, images?: Map<string,string>, bounds?: Box) {
  const svg = await portableSlide(original, images, carlitoFonts);
  width = Math.max(1, width);
  height = Math.max(1, height);
  const image = await decode(svg, width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0);
  const stage = original.parentElement;
  if (stage?.hasAttribute("data-stage") && stage.childElementCount > 1) {
    const scale = Math.min(width / stage.clientWidth, height / stage.clientHeight);
    if (Number.isFinite(scale)) await paintHtml(ctx, stage, scale, width, height);
  }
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

export async function paintVideo(ctx: CanvasRenderingContext2D, original: SVGSVGElement) {
  const box = original.viewBox.baseVal;
  const stage = original.parentElement!;
  stage.style.width = box.width + "px";
  stage.style.height = box.height + "px";
  const {width, height} = ctx.canvas;
  const scale = Math.min(width / box.width, height / box.height);
  const w = Math.max(1, Math.round(box.width * scale)), h = Math.max(1, Math.round(box.height * scale));
  const left = Math.floor((width-w)/2), top = Math.floor((height-h)/2);
  const image = await decode(await portableSlide(original), w, h);
  ctx.drawImage(image, left, top);
  if (stage.childElementCount > 1) await paintHtml(ctx, stage, scale, w, h, left, top);
}

async function paintHtml(ctx: CanvasRenderingContext2D, stage: HTMLElement, scale: number,
  w: number, h: number, left = 0, top = 0) {
  // HtmlMorph projects onto sibling layers in stage coordinates. Blend
  // each pair in isolation so the slide background isn't added as well.
  for (const layer of stage.querySelectorAll<HTMLElement>(":scope > div")) {
    const surface = document.createElement("canvas");
    surface.width = Math.max(1, Math.round(parseFloat(layer.style.width) * scale));
    surface.height = Math.max(1, Math.round(parseFloat(layer.style.height) * scale));
    const blend = surface.getContext("2d")!;
    blend.globalCompositeOperation = "lighter";
    for (const child of layer.querySelectorAll("iframe")) {
      const { clientWidth: width, clientHeight: height } = child;
      if (!width || !height) continue;
      const img = await decode(pageArtwork(child, width, height), width, height);
      blend.globalAlpha = Number(child.parentElement!.style.opacity);
      blend.drawImage(img, 0, 0, surface.width, surface.height);
    }
    ctx.save();
    ctx.translate(left, top);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.scale(scale, scale);
    const {a,b,c,d,e,f} = new DOMMatrix(layer.style.transform);
    ctx.transform(a,b,c,d,e,f);
    ctx.globalAlpha = Number(layer.style.opacity);
    ctx.drawImage(surface, 0, 0, surface.width / scale, surface.height / scale);
    ctx.restore();
    surface.width = surface.height = 0;
  }
}

function pageArtwork(node: HTMLIFrameElement, w: number, h: number) {
  const ns = "http://www.w3.org/2000/svg";
  const art = document.createElementNS(ns, "svg");
  const body = document.createElementNS(ns, "foreignObject");
  body.setAttribute("width", String(w));
  body.setAttribute("height", String(h));
  // Keep the sandbox's element hierarchy. A div wrapper drops body
  // selectors, inherited html variables and the viewport height chain.
  // Playback has per-frame inline styles. Design has an opaque iframe
  // and only exposes the sanitized source, parsed in a detached document.
  const source = htmlSource.get(node);
  const doc = node.contentDocument;
  if (doc && !node.hasAttribute("srcdoc")) {
    const page = doc.documentElement.cloneNode(true) as HTMLElement;
    if (source !== undefined) {
      // Live previews use Web Animations. Recorded pages already have
      // these values inline and need no second style measurement.
      const elements = page.querySelectorAll("body *");
      for (const [i, style] of projectedStyles(doc)) elements[i].setAttribute("style", style);
    }
    body.append(page);
  } else if (source !== undefined) {
    const page = document.implementation.createHTMLDocument().documentElement;
    page.innerHTML = sandboxHead + source;
    body.append(page);
  }
  art.append(body);
  return art;
}

async function portableSlide(original: SVGSVGElement, images?: Map<string,string>, bundledFonts?: string) {
  const svg = original.cloneNode(true) as SVGSVGElement;
  const families = new Set<string>();
  const source = original.querySelectorAll<HTMLElement | SVGElement>("*");
  const copies = svg.querySelectorAll<HTMLElement | SVGElement>("*");
  for (const [i, node] of source.entries()) {
    const copy = copies[i];
    if (node instanceof HTMLIFrameElement) {
      const box = node.closest("foreignObject")!;
      const w = box.width.baseVal.value, h = box.height.baseVal.value;
      const image = document.createElementNS(svg.namespaceURI!, "image");
      image.setAttribute("href", svgUrl(pageArtwork(node, w, h), w, h));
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
  const rules = bundledFonts && families.has("Carlito") ? [bundledFonts] : [];
  for (const face of document.fonts) {
    if (!families.has(face.family)) continue;
    const file = fontFiles.get(face);
    if (!file) continue;
    const url = typeof file === "string" ? file : await dataUrl(file);
    rules.push(`@font-face{font-family:"${CSS.escape(face.family)}";font-weight:${face.weight};font-style:${face.style};src:url("${url}")}`);
  }
  if (rules.length) {
    const fonts = document.createElementNS(svg.namespaceURI!,"style");
    fonts.textContent = rules.join("\n");
    svg.prepend(fonts);
  }
  svg.removeAttribute("class");
  return svg;
}
