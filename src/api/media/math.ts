import { typeset } from "../../../vendor/mathjax/tex.js";
import type { Box } from "../scene";

export type Glyph = {
  symbol: string;
  path: string;
  text?: string;
  color?: string;
  matrix: DOMMatrix;
};

const cache = new Map<string, { width: number; height: number; glyphs: Glyph[] }>();

// Retain only geometry and literal colors. Nothing from the parsed tree is
// inserted into the live document, including links and foreign attributes.
function equation(source: string) {
  const saved = cache.get(source);
  if (saved) return saved;
  if (!source.trim() || source.length > 8192) throw new Error("invalid_math");
  const doc = new DOMParser().parseFromString(typeset(source), "image/svg+xml");
  const svg = doc.querySelector("svg");
  if (!svg || doc.querySelector('[data-mml-node="merror"]')) throw new Error("invalid_math");
  const { x, y, width, height } = svg.viewBox.baseVal;
  if (!(width > 0 && height > 0)) throw new Error("invalid_math");
  const glyphs: Glyph[] = [];
  for (const node of svg.querySelectorAll<SVGGraphicsElement>("path,rect,text")) {
    let matrix = new DOMMatrix();
    let color: string | undefined;
    for (
      let g: SVGGraphicsElement | null = node;
      g && g !== svg;
      g = g.parentElement as SVGGraphicsElement | null
    ) {
      const fill = g.getAttribute("fill");
      if (fill && fill !== "currentColor" && CSS.supports("color", fill)) color ??= fill;
      const local = g.transform.baseVal.consolidate();
      if (local) matrix.preMultiplySelf(DOMMatrix.fromMatrix(local.matrix));
    }
    matrix.preMultiplySelf(new DOMMatrix().translate(-x, -y));
    let path = node.getAttribute("d") ?? "";
    if (node.localName === "rect") {
      matrix.translateSelf(Number(node.getAttribute("x")), Number(node.getAttribute("y")));
      matrix.scaleSelf(Number(node.getAttribute("width")), Number(node.getAttribute("height")));
      path = "M0 0H1V1H0Z";
    }
    const text = node.localName === "text" ? (node.textContent ?? "") : undefined;
    const key = node.getAttribute("data-c") ?? text ?? path;
    glyphs.push({ symbol: key, path, text, matrix, color });
  }
  if (!glyphs.length) throw new Error("invalid_math");
  const result = { width, height, glyphs };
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
