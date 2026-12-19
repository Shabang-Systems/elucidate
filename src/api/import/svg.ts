import { svgText, readSvgRuns, type SvgLine } from "./svg-text";
import { svgPaint, defaults } from "./svg-style";
import { applySvgOpacity, paintPath } from "./svg-paint";
import type { Artwork } from "../media/pdf";
import { svgGeometry, svgLength, svgMask, svgTransform } from "./svg-geometry";
import type { PdfClip } from "../media/pdf-clip";
import type { Box } from "../scene";

// Read only supported geometry and label attributes. Never attach package markup to the editor DOM.
// Unsupported paint or clipping sends the entire picture to the image decoder.
export async function svgPaths(node: Element, box: Box, parent: DOMMatrix, layers: Artwork[],
  clips: PdfClip[] = [], inherited = defaults, instances = { active: new Set<Element>(), remaining: 16384, characters: 4 * 1024 * 1024 }): Promise<boolean> {
  // Count expanded nodes too. A short chain of reused groups can multiply the work.
  if (instances.active.size && --instances.remaining < 0) return false;
  if (node.localName === "defs" || node.localName === "clipPath") return !node.getElementsByTagNameNS("*", "style").length;
  if (["title", "desc", "metadata", "linearGradient", "radialGradient"].includes(node.localName)) return true;
  if (!["svg", "g", "use", "text", "path", "line", "circle", "ellipse", "rect", "polygon", "polyline"].includes(node.localName)) return false;
  const start = layers.length;
  const paint = svgPaint(node, inherited, instances);
  if (!paint) return false;
  const matrix = svgTransform(node, parent);
  if (!matrix) return false;
  if (paint.clip) {
    const mask = node.ownerDocument.getElementById(paint.clip);
    const boundary = mask?.firstElementChild;
    if (!mask || mask.localName !== "clipPath" || !boundary || mask.children.length !== 1 ||
        node.localName === "use" || --instances.remaining < 0 || clips.length >= 32) return false;
    const base = svgTransform(mask, matrix);
    const transform = base && svgTransform(boundary, base);
    const group = svgPaint(mask, defaults, instances);
    const shape = group && svgPaint(boundary, group, instances);
    const d = svgGeometry(boundary);
    if (!transform || !d || !shape || group?.clip || shape.clip || boundary.children.length ||
        (instances.characters -= d.length) < 0) return false;
    clips = [...clips, svgMask(d, transform, shape.clipOdd)];
  }
  if (node.localName === "use") {
    const href = node.getAttribute("href") ?? node.getAttribute("xlink:href");
    if (!href?.startsWith("#") || href.length < 2 || instances.active.size >= 32) return false;
    const target = node.ownerDocument.getElementById(href.slice(1));
    if (!target || ["svg","defs","clipPath"].includes(target.localName) || instances.active.has(target)) return false;
    const x = svgLength(node, "x"), y = svgLength(node, "y");
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    instances.active.add(target);
    const painted = await svgPaths(target, box, matrix.translate(x, y), layers, clips, paint, instances);
    instances.active.delete(target);
    return painted && applySvgOpacity(layers, start, paint.opacity);
  }
  if (node.localName === "svg" || node.localName === "g") {
    for (const part of node.children) {
      if (part.localName === "svg" || !await svgPaths(part, box, matrix, layers, clips, paint, instances)) return false;
    }
    return applySvgOpacity(layers, start, paint.opacity);
  }
  if (node.localName === "text") {
    if (clips.length) return false;
    const lines: SvgLine[] = [];
    if (!readSvgRuns(node, paint, lines, instances)) return false;
    for (const line of lines) {
      const text = line.text.replace(/ $/, "");
      if (!text) continue;
      const label = svgText(text, line.point, matrix, box, line.paint, line.runs);
      if (!label) return false;
      layers.push(label);
    }
    return applySvgOpacity(layers, start, paint.opacity);
  }
  if (node.children.length) return false;
  if (node.localName === "line") paint.fill = "none";
  const ref = /^url\(\s*(['"]?)#([^'"\s)]+)\1\s*\)$/i.exec(paint.fill);
  const definition = ref ? node.ownerDocument.getElementById(ref[2]) : null;
  // Reused gradients expand into individual editable stops on each path.
  if (ref && (!definition || (instances.remaining -= definition.children.length) < 0)) return false;
  const source = { box, matrix, paint, layers, definition, clips };
  return await paintPath(source, svgGeometry(node)) && applySvgOpacity(layers, start, paint.opacity);
}
