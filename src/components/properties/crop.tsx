import { useEffect } from "react";
import { RotateCcw } from "lucide-react";
import type { ImageCrop } from "../../api/scene";
import { editScene, previewCrops } from "../../api/slides";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";

const s = STRINGS.properties;
const full: ImageCrop = [0, 0, 0, 0];

export function CropFields({ ids }: { ids: string[] }) {
  const dispatch = useAppDispatch();
  const objects = useAppSelector(state => state.slides.objects);
  const preview = useAppSelector(state => state.slides.viewport.cropPreview);
  useEffect(() => () => { dispatch(previewCrops(undefined)); }, [dispatch]);
  const saved = ids.map(id => {
    const content = objects[id].content;
    return content.kind === "image" && content.crop || full;
  });
  const values = ids.map((id, i) => preview?.[id] ?? saved[i]);
  const update = (edge: number, percent: number, live = false) => {
    const crops: Record<string, ImageCrop> = {};
    ids.forEach((id, i) => {
      const next: ImageCrop = edge < 0 ? [...full] : [...saved[i]];
      if (edge >= 0) next[edge] = percent / 100;
      crops[id] = next;
    });
    dispatch(previewCrops(live ? crops : undefined));
    if (!live) dispatch(editScene({ type: "setCrops", crops }));
  };
  return <section className="grid grid-cols-2 gap-2" aria-label={s.crop}>
    <h2 className="col-span-full flex items-center justify-between font-semibold">{s.crop}
      <button type="button" aria-label={s.resetCrop} title={s.resetCrop} disabled={!saved.some(crop => crop.some(Boolean))}
        className="cursor-pointer text-control-muted hover:text-tool-active disabled:opacity-40" onClick={() => update(-1, 0)}>
        <RotateCcw size={14} />
      </button>
    </h2>
    {s.cropEdges.map((label, i) => <div key={label} className="grid min-w-0 gap-1">
      <span className="text-control-muted">{label}</span>
      <NumberField label={label} unit={s.percent} min={-10000}
        max={99.99 - Math.max(...saved.map(crop => crop[(i+2)%4])) * 100}
        value={values[0][i]*100} mixed={values.some(crop => crop[i] !== values[0][i])}
        onCancel={() => dispatch(previewCrops(undefined))} onChange={(n, live) => update(i, n, live)} />
    </div>)}
  </section>;
}
