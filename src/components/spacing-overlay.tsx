import { useId } from "react";
import { inset, type Layout, type SpacingHint } from "../api/frame";
import type { Box } from "../api/scene";
import { useAppSelector } from "../api/store";
import type { Item } from "./scene";

type Props = { id: string; items: Map<string, Item>; hint: SpacingHint; zoom: number };

// Rust emits children in flow order. A restart along the main axis starts
// a new flex line, so wrapped gaps need only one pass over the children.
function gapBands(children: Box[], layout: Layout, horizontal: boolean, frame: Box) {
  const row = layout.direction === "row";
  const axis = row ? "x" : "y";
  const size = row ? "width" : "height";
  const cross = row ? "y" : "x";
  const extent = row ? "height" : "width";
  const gap = horizontal ? layout.gapX : layout.gapY;
  const bands: Box[] = [];
  const content = inset(frame, layout.padding);
  let start = 0;
  let previousEnd: number | undefined;
  while (start < children.length) {
    let end = start + 1;
    let near = children[start][cross];
    let far = near + children[start][extent];
    while (end < children.length) {
      const item = children[end];
      const prior = children[end - 1];
      if (layout.wrap && item[axis] < prior[axis] + prior[size] - 0.001) break;
      near = Math.min(near, item[cross]);
      far = Math.max(far, item[cross] + item[extent]);
      end++;
    }
    if (horizontal === row) {
      for (let i = start + 1; i < end; i++) {
        const before = children[i - 1];
        const at = (before[axis] + before[size] + children[i][axis] - gap) / 2;
        bands.push({ ...content, [axis]: at, [size]: gap, [cross]: near, [extent]: far - near });
      }
    } else if (previousEnd !== undefined) {
      bands.push({ ...content, [cross]: (previousEnd + near - gap) / 2, [extent]: gap });
    }
    previousEnd = far;
    start = end;
  }
  return bands;
}

export function SpacingOverlay({ id, items, hint, zoom }: Props) {
  const pattern = useId().replace(/:/g, "");
  const objects = useAppSelector(state => state.slides.objects);
  const draft = useAppSelector(state => state.slides.viewport.layoutPreview);
  const item = items.get(id);
  if (!item) return null;
  const layout = draft?.layout ?? (item.content?.kind === "frame" ? item.content.layout : undefined);
  let bands: Box[];
  if (hint.field === "padding" || hint.field === "margin") {
    const margin = hint.field === "margin";
    const edges = margin ? (draft?.sizing ?? objects[id]?.sizing)?.margin : layout?.padding;
    if (!edges) return null;
    const outer = margin ? inset(item, edges, -1) : item;
    const inner = margin ? item : inset(item, edges);
    bands = [
      { x: outer.x, y: outer.y, width: outer.width, height: Math.min(edges[0], outer.height) },
      { x: inner.x + inner.width, y: inner.y, width: Math.min(edges[1], outer.width), height: inner.height },
      { x: outer.x, y: inner.y + inner.height, width: outer.width, height: Math.min(edges[2], outer.height) },
      { x: outer.x, y: inner.y, width: Math.min(edges[3], outer.width), height: inner.height },
    ];
    if (hint.side !== undefined) bands = [bands[hint.side]];
  } else {
    if (!layout) return null;
    const children: Box[] = [];
    for (const child of items.values()) {
      if (child.frame !== id) continue;
      const margin = objects[child.id]?.sizing?.margin;
      children.push(margin ? inset(child, margin, -1) : child);
    }
    bands = gapBands(children, layout, hint.field === "gapX", item);
  }
  return <g data-spacing={hint.field} pointerEvents="none">
    <defs>
      <pattern id={pattern} patternUnits="userSpaceOnUse" width={6} height={6}
        patternTransform={`scale(${1 / zoom}) rotate(45)`}>
        <rect width={6} height={6} className="fill-spacing-band" />
        <rect width={1} height={6} className="fill-spacing-stripe" />
      </pattern>
    </defs>
    {bands.map(({ x, y, width, height }, i) => width && height
      ? <rect key={i} x={x} y={y} width={width} height={height} fill={`url(#${pattern})`} />
      : <line key={i} x1={x} x2={x + width} y1={y} y2={y + height} vectorEffect="non-scaling-stroke"
          strokeDasharray="3 3" className="stroke-spacing-stripe" />)}
  </g>;
}
