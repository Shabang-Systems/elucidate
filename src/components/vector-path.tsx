import { PathStroke } from "./path-stroke";
import { useAppSelector } from "../api/store";
import { PathEditor } from "./path-editor";
import type { Box } from "../api/scene";
import { pathData, type PathContent } from "../api/path";
import type { ObjectStyle } from "../api/style";

type Props = { ghost?: boolean; id: string; box: Box; content: PathContent; style: ObjectStyle; interactive?: boolean; zoom?: number };

export function VectorPath({ ghost, id, box, content, style, interactive, zoom }: Props) {
  const bending = useAppSelector(state => state.slides.viewport.tool === "bend");
  const editing = useAppSelector(state => state.slides.viewport.editingPath === id);
  if (!ghost && editing && zoom) return <PathEditor id={id} box={box} content={content} style={style} zoom={zoom} />;
  const d = pathData(content.nodes, content.closed, box.width, box.height);
  return <g transform={`translate(${box.x} ${box.y})`}>
    <PathStroke data-object={id} d={d} paint={style} closed={content.closed}
      fill={content.closed ? style.fill : "none"} className="cursor-move"
      pointerEvents={interactive && content.closed ? "all" : "none"} />
    {!ghost && bending && zoom && <path data-bend={id} d={d} fill="none" stroke="transparent" pointerEvents="stroke"
      strokeWidth={Math.max(14 / zoom, style.strokeWidth)} className="cursor-crosshair hover:stroke-object-hover/30" />}
    {interactive && zoom && <path data-object={id} d={d} fill="none" stroke="transparent"
      strokeWidth={Math.max(10 / zoom, style.strokeWidth)} pointerEvents="stroke" className="cursor-move" />}
  </g>;
}
