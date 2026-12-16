import { dragArc, radial, type CircularArc } from "../api/arc";
import { editScene, previewArcs } from "../api/slides";
import { useAppDispatch, useAppSelector } from "../api/store";
import { STRINGS } from "../assets/strings.js";
import { DragDot } from "./ui/drag-dot";

type Props = { id: string; radius: number; arc: CircularArc };

function positions(arc: CircularArc, radius: number) {
  const inset = Math.max(radius * 0.6, radius - 10);
  return {
    sweep: radial(arc.start + arc.sweep, inset),
    start: radial(arc.start, inset),
    ratio: radial(arc.start + arc.sweep / 2, radius * arc.ratio / 100),
  };
}

export function ArcHandles({ id, radius, arc }: Props) {
  const dispatch = useAppDispatch();
  const view = useAppSelector(state => state.slides.viewport.arcPreview?.[id]) ?? arc;
  const initial = positions(arc, radius);
  const current = positions(view, radius);
  return <g transform={`translate(${radius} ${radius})`}>
    {(["sweep", "start", "ratio"] as const).map(field => {
      if (field === "start" && Math.abs(view.sweep) === 360 && Math.abs(arc.sweep) === 360) return null;
      return <DragDot key={field} id={id} {...current[field]} label={STRINGS.properties[field]} marked={field === "start"}
        onCancel={() => dispatch(previewArcs(null))}
        onDrag={(delta, drop) => {
          const point = { x: initial[field].x + delta.x, y: initial[field].y + delta.y };
          const arcs = { [id]: dragArc(view, field, point, radius) };
          dispatch(previewArcs(drop ? null : arcs));
          if (drop) dispatch(editScene({ type: "setArcs", arcs }));
        }} />;
    })}
  </g>;
}
