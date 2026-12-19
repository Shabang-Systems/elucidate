import { typeset } from "../../../vendor/mathjax/tex.js";
import type { Box } from "../scene";

export type Glyph = {
  symbol: string;
  path: string;
  text?: string;
  color?: string;
  matrix: DOMMatrix;
  clip?: Box;
};

const cache = new Map<string, { width: number; height: number; baseline: number; glyphs: Glyph[] }>();

// Retain only geometry and literal colors. Nothing from the parsed tree is
// inserted into the live document, including links and foreign attributes.
export function equation(source: string) {
  const saved = cache.get(source);
  if (saved) return saved;
  if (!source.trim() || source.length > 8192) throw new Error("invalid_math");
  const doc = new DOMParser().parseFromString(typeset(source), "image/svg+xml");
  const svg = doc.querySelector("svg");
  if (!svg || doc.querySelector('[data-mml-node="merror"]')) throw new Error("invalid_math");
  const { x, y, width, height } = svg.viewBox.baseVal;
  if (!(width > 0 && height > 0)) throw new Error("invalid_math");
  const glyphs: Glyph[] = [];
  for (const node of svg.querySelectorAll<SVGGraphicsElement>("path,rect,line,text")) {
    let matrix = new DOMMatrix();
    let color: string | undefined, clip: Box | undefined;
    for (
      let g: SVGGraphicsElement | null = node;
      g && g !== svg;
      g = g.parentElement as SVGGraphicsElement | null
    ) {
      const fill = g.getAttribute("fill");
      if (fill && fill !== "none" && fill !== "currentColor" && CSS.supports("color", fill)) color ??= fill;
      // MathJax joins tall delimiters and wide accents with clipped,
      // axis-aligned pieces inside a second SVG viewport.
      if (g instanceof SVGSVGElement) {
        const view = g.viewBox.baseVal;
        const w = g.width.baseVal.value, h = g.height.baseVal.value;
        const scale = Math.min(w / view.width, h / view.height);
        const inverse = matrix.inverse();
        const a = inverse.transformPoint(view);
        const b = inverse.transformPoint({ x: view.x + view.width, y: view.y + view.height });
        clip = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x-a.x), height: Math.abs(b.y-a.y) };
        matrix.preMultiplySelf(new DOMMatrix()
          .translate(g.x.baseVal.value + (w - view.width*scale)/2, g.y.baseVal.value + (h - view.height*scale)/2)
          .scale(scale).translate(-view.x, -view.y));
      }
      const local = g.transform.baseVal.consolidate();
      if (local) matrix.preMultiplySelf(DOMMatrix.fromMatrix(local.matrix));
    }
    matrix.preMultiplySelf(new DOMMatrix().translate(-x, -y));
    let path = node.getAttribute("d") ?? "";
    if (node.localName === "line") {
      // MathJax draws enclosure sides and cancellation strokes with flat caps.
      const x = Number(node.getAttribute("x1")), y = Number(node.getAttribute("y1"));
      const dx = Number(node.getAttribute("x2")) - x, dy = Number(node.getAttribute("y2")) - y;
      const width = Number(node.getAttribute("stroke-width")), length = Math.hypot(dx, dy);
      if (!length || !width) continue;
      matrix.translateSelf(x, y).rotateSelf(Math.atan2(dy, dx) * 180 / Math.PI);
      matrix.scaleSelf(length, width);
      path = "M0 -.5H1V.5H0Z";
    } else if (node.localName === "rect") {
      matrix.translateSelf(Number(node.getAttribute("x")), Number(node.getAttribute("y")));
      const w = Number(node.getAttribute("width")), h = Number(node.getAttribute("height"));
      const stroke = Number(node.getAttribute("stroke-width"));
      if (node.getAttribute("fill") === "none" && stroke > 0) {
        // Opposite winding keeps the middle open when the glyph is filled.
        const r = stroke / 2;
        path = `M${-r} ${-r}H${w+r}V${h+r}H${-r}ZM${r} ${r}V${h-r}H${w-r}V${r}Z`;
      } else {
        matrix.scaleSelf(w, h);
        path = "M0 0H1V1H0Z";
      }
    }
    const text = node.localName === "text" ? (node.textContent ?? "") : undefined;
    const key = node.getAttribute("data-c") ?? text ?? path;
    glyphs.push({ symbol: key, path, text, matrix, color, clip });
  }
  if (!glyphs.length) throw new Error("invalid_math");
  const result = { width, height, baseline: -y, glyphs };
  if (cache.size >= 96) cache.delete(cache.keys().next().value!);
  cache.set(source, result);
  return result;
}

export function mathSize(source: string) {
  const { width, height } = equation(source);
  const scale = Math.min(0.072, 1440 / width, 810 / height);
  return { width: width * scale, height: height * scale };
}

export function mathGlyphs(source: string, box: Box, fill: string) {
  try {
    const layout = equation(source);
    const transform = new DOMMatrix()
      .translate(box.x, box.y)
      .scale(box.width / layout.width, box.height / layout.height);
    return layout.glyphs.map((g) => ({
      ...g,
      color: g.color ?? fill,
      matrix: transform.multiply(g.matrix),
    }));
  } catch {
    // An invalid hand-edited equation should not prevent the slide opening.
    return [];
  }
}
