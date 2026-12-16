import { Diamond } from "../cels/diamond";
import { fullCircle, type CircularArc } from "../../api/arc";
import { mixedKeys } from "../../api/selection-style";
import { editScene, previewArcs } from "../../api/slides";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";

const s = STRINGS.properties;

export function ArcFields({ ids }: { ids: string[] }) {
  const dispatch = useAppDispatch();
  const { objects, viewport } = useAppSelector(state => state.slides);
  const saved = ids.map(id => {
    const content = objects[id].content;
    return content.kind === "circle" && content.arc || fullCircle;
  });
  const values = ids.map((id, index) => viewport.arcPreview?.[id] ?? saved[index]);
  const mixed = mixedKeys(values);
  return <section aria-label={s.arc} className="grid grid-cols-3 gap-1.5">
    {(["start", "sweep", "ratio"] as const).map(field =>
      <div key={field} className="grid min-w-0 gap-1">
        <span className="flex items-center justify-between font-medium">{s[field]}<Diamond path={`content.arc.${field}`} /></span>
        <NumberField label={s[field]} unit={field === "ratio" ? s.percent : s.degrees}
          min={field === "sweep" ? -360 : 0} max={field === "ratio" ? 99 : 360}
          value={values[0][field]} mixed={mixed.has(field)} onCancel={() => dispatch(previewArcs(null))}
          onChange={(n, preview) => {
            const arcs: Record<string, CircularArc> = {};
            ids.forEach((id, i) => { arcs[id] = { ...saved[i], [field]: field === "sweep" && !n ? 1 : n }; });
            dispatch(previewArcs(preview ? arcs : null));
            if (!preview) dispatch(editScene({ type: "setArcs", arcs }));
          }} />
      </div>)}
  </section>;
}
