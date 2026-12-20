import { ArcHandles } from "./arc-handles";
import { fullCircle } from "../api/arc";
import { handles } from "../api/selection";
import { useAppSelector } from "../api/store";
import ResizeHandle from "./resize-handle";
import type { Item } from "./scene";

type BoxProps = { item: Item; zoom?: number; selected?: boolean; moving?: boolean; multiple?: boolean };

export default function SelectionBox({ item, selected, moving, multiple, zoom: scale }: BoxProps) {
  const { zoom: cameraZoom, resize } = useAppSelector(state => state.slides.viewport);
  const zoom = scale ?? cameraZoom;
  const { id } = item;
  const preview = resize?.id === id ? resize : null;
  const content = preview?.content ?? item.content;
  const box = preview?.box ?? item;
  const width = box.width * zoom;
  const height = box.height * zoom;
  const transform = moving ? "translate(var(--drag-x), var(--drag-y))" : undefined;
  const rotation = item.rotation ? `rotate(${item.rotation} ${box.x+box.width/2} ${box.y+box.height/2})` : undefined;
  const focus = selected ? "stroke-object-focus" : "stroke-object-hover";
  if (content?.kind === "path" && content.tool === "line") {
    const points = content.nodes.map(node => ({ x: node.x * width, y: node.y * height }));
    return <g style={{ transform }} pointerEvents="none">
      <g transform={`${rotation ?? ""} translate(${box.x} ${box.y}) scale(${1 / zoom})`}>
        <line data-selection={selected ? "selected" : "hovered"} className={focus}
          x1={points[0].x} y1={points[0].y} x2={points[1].x} y2={points[1].y} />
        {selected && !multiple && !moving && points.map(({ x, y }, index) =>
          <g key={index} transform={`translate(${x} ${y})`}>
            <circle r={4} className="stroke-object-focus fill-handle" />
            <circle data-object={id} data-endpoint={index} r={7} fill="transparent" pointerEvents="all" className="cursor-crosshair" />
          </g>)}
      </g>
    </g>;
  }
  return (
    <g style={{ transform }}>
      <g transform={`${rotation ?? ""} translate(${box.x} ${box.y}) scale(${1 / zoom})`} pointerEvents="none">
        <rect data-selection={selected ? "selected" : "hovered"} width={width} height={height} fill="none"
          className={`drop-shadow-[0_0_2px_var(--color-object-glow)] ${focus}`} />
        {selected && content && !moving && !multiple && (
          <>
            <rect data-object={id} x={-2} y={-2} width={width + 4} height={height + 4}
              fill="none" stroke="transparent" strokeWidth={6} pointerEvents="stroke" className="cursor-move" />
            {handles[content.kind].map(handle => (
              <ResizeHandle key={handle} id={id} handle={handle} width={width} height={height} />
            ))}
            {content.kind === "circle" && <ArcHandles id={id} arc={content.arc ?? fullCircle} radius={width / 2} />}
          </>
        )}
      </g>
    </g>
  );
}
