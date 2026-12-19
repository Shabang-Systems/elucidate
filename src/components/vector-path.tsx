import { STRINGS } from "../assets/strings.js";
import { PathStroke } from "./path-stroke";
import { useAppSelector } from "../api/store";
import { PathEditor } from "./path-editor";
import type { Box } from "../api/scene";
import { pathData, pathEllipse, type PathContent } from "../api/path";
import type { ObjectStyle } from "../api/style";

type Props = { ghost?: boolean; id: string; box: Box; content: PathContent; style: ObjectStyle; interactive?: boolean; zoom?: number };

export function VectorPath({ ghost, id, box, content, style, interactive, zoom }: Props) {
  const tool = useAppSelector(state => state.slides.viewport.tool);
  const editing = useAppSelector(state => state.slides.viewport.editingPath === id);
  if (!ghost && editing && zoom) return <PathEditor id={id} box={box} content={content} style={style} zoom={zoom} />;
  const d = pathData(content.nodes, content.closed, box.width, box.height);
  return <g transform={`translate(${box.x} ${box.y})`}>
    <PathStroke data-object={id} d={d} paint={style} closed={content.closed}
      ellipse={content.closed ? pathEllipse(content.nodes, box.width, box.height) : undefined}
      fill={content.closed ? style.fill : "none"} className="cursor-move"
      pointerEvents={interactive && content.closed ? "all" : "none"} />
    {!ghost && (tool === "bend" || tool === "pen") && zoom && <path data-bend={tool === "bend" ? id : undefined} data-insert={tool === "pen" ? id : undefined} d={d} fill="none" stroke="transparent" pointerEvents="stroke"
      strokeWidth={Math.max(14 / zoom, style.strokeWidth)} className="cursor-crosshair hover:stroke-object-hover/30">
      {tool === "bend" && <title>{STRINGS.editor.openCurve}</title>}
    </path>}
    {interactive && tool !== "pen" && tool !== "bend" && zoom && <path data-object={id} d={d} fill="none" stroke="transparent"
      strokeWidth={Math.max(10 / zoom, style.strokeWidth)} pointerEvents="stroke" className="cursor-move" />}
  </g>;
}
