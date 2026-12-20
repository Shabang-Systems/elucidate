import { svgText, readSvgRuns, type SvgLine } from "./svg-text";
import { svgPaint, defaults } from "./svg-style";
import { applySvgOpacity, paintPath } from "./svg-paint";
import type { Artwork } from "../media/pdf";
import { contours } from "../path";
import { fillNodes } from "../media/pdf-intersection";
import { svgBoundary } from "./svg-clip";
import { svgGeometry, svgInstance, svgTransform } from "./svg-geometry";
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
  const matrix = svgTransform(node, parent, paint.viewport);
  if (!matrix) return false;
  if (paint.clip) {
    const mask = node.ownerDocument.getElementById(paint.clip);
    if (!mask || mask.localName !== "clipPath" || clips.length >= 32) return false;
    const region = svgBoundary(mask, matrix, instances, { ...defaults, viewport: paint.viewport }, node);
    if (!region) return false;
    clips = [...clips, { contours: contours(fillNodes(region)), evenOdd: region.fillRule === "evenodd" }];
  }
  if (node.localName === "use") {
    const target = svgInstance(node, instances.active);
    if (!target) return false;
    instances.active.add(target);
    const painted = await svgPaths(target, box, matrix, layers, clips, paint, instances);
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
    const lines: SvgLine[] = [];
    if (!readSvgRuns(node, paint, lines, instances)) return false;
    for (const line of lines) {
      const text = line.text.replace(/ $/, "");
      if (!text) continue;
      const label = svgText(text, line.point, matrix, box, line.paint, line.runs, clips);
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
  return await paintPath(source, svgGeometry(node, paint.viewport)) && applySvgOpacity(layers, start, paint.opacity);
}
