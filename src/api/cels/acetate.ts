import type { Item } from "../../components/scene";
import type { Box } from "../scene";

export function onionLayer(items: Item[] | undefined, current: Map<string, Item>, slide: string, nearer?: Map<string, Item>) {
  if (!items) return [];
  const marks = items.filter(item => {
    if (item.parent !== slide || item.show === false || item.opacity === 0) return false;
    return [current.get(item.id), nearer?.get(item.id)].every(other => {
      if (!other || other.show === false) return true;
      return item.x !== other.x || item.y !== other.y || item.width !== other.width || item.height !== other.height
        || (item.rotation ?? 0) !== (other.rotation ?? 0) || (item.opacity ?? 1) !== (other.opacity ?? 1)
        || JSON.stringify(item.content) !== JSON.stringify(other.content)
        || JSON.stringify(item.style) !== JSON.stringify(other.style)
        || JSON.stringify(item.paragraphs) !== JSON.stringify(other.paragraphs);
    });
  });
  if (!marks.some(m => m.frame)) return marks;
  // Preserve clipping geometry without painting a second copy of the frame.
  const visible = new Set(marks.map(m => m.id));
  const parents = new Set(marks.map(m => m.frame));
  for (let i = items.length - 1; i >= 0; i--) {
    if (parents.has(items[i].id)) parents.add(items[i].frame);
  }
  return items.filter(m => visible.has(m.id) || parents.has(m.id))
    .map(m => visible.has(m.id) ? m : { ...m, show: false });
}

// A flexible sheet is hinged along one vertical edge. Integrate a progressively
// steeper tangent without stretching the film, then project through a pinhole.
export function projectFilm(box: Box, progress: number, direction: number) {
  const { width, height, x, y } = box;
  const slices = 20, step = width / slices;
  const hinge = direction > 0 ? x : x + width;
  const center = x + width / 2;
  const lens = width * 3.5;
  const columns = [];
  let surface = hinge, depth = 0;
  for (let i = 0; i <= slices; i++) {
    const scale = lens / (lens - depth);
    columns.push({
      source: hinge + direction * step * i,
      x: center + (surface - center) * scale,
      y: y - height * (scale - 1) / 2,
      scale,
    });
    const u = (i + 0.5) / slices;
    const theta = progress * (0.11 + 0.82 * u ** 3);
    surface += direction * step * Math.cos(theta);
    depth += step * Math.sin(theta);
  }
  return columns;
}
