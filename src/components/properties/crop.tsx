import { useEffect } from "react";
import { FlipHorizontal, FlipVertical, RotateCcw } from "lucide-react";
import type { ImageCrop, ImageTile } from "../../api/scene";
import { editScene, previewCrops, previewShear, previewTiles } from "../../api/slides";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";

const s = STRINGS.properties;
const full: ImageCrop = [0, 0, 0, 0];

export function CropFields({ ids }: { ids: string[] }) {
  const dispatch = useAppDispatch();
  const objects = useAppSelector(state => state.slides.objects);
  const preview = useAppSelector(state => state.slides.viewport.cropPreview);
  const shearPreview = useAppSelector(state => state.slides.viewport.shearPreview);
  const tilePreview = useAppSelector(state => state.slides.viewport.tilePreview);
  useEffect(() => () => {
    dispatch(previewCrops(undefined));
    dispatch(previewTiles(undefined));
    dispatch(previewShear(undefined));
  }, [dispatch]);
  const tiles = ids.map(id => {
    const { content, width, height } = objects[id];
    return tilePreview?.[id] ?? (content.kind === "image" && content.tile || {
      enabled: false, width: Math.max(.1, width/2), height: Math.max(.1, height/2), x: 0, y: 0, flipX: false, flipY: false,
    });
  });
  const updateTiles = (patch: Partial<ImageTile>, live = false) => {
    const next = Object.fromEntries(ids.map((id,i) => [id, { ...tiles[i], ...patch }]));
    dispatch(previewTiles(live ? next : undefined));
    if (!live) dispatch(editScene({ type: "setTiles", tiles: next }));
  };
  const enabled = tiles.every(tile => tile.enabled);
  const shears = ids.map(id => {
    const content = objects[id].content;
    return shearPreview?.[id] ?? (content.kind === "image" ? content.shear ?? 0 : 0);
  });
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
    <div className="col-span-full grid grid-cols-2 items-center gap-2">
      <span className="text-control-muted">{s.shear}</span>
      <NumberField label={s.shear} unit={s.percent} min={-99.99} max={99.99}
        value={shears[0]*100} mixed={shears.some(value => value !== shears[0])}
        onCancel={() => dispatch(previewShear(undefined))} onChange={(n, live) => {
          const value = n / 100;
          dispatch(previewShear(live ? Object.fromEntries(ids.map(id => [id, value])) : undefined));
          if (!live) dispatch(editScene({ type: "setImageShear", ids, value }));
        }} />
    </div>
    <div className="col-span-full flex items-center gap-2">
      <label className="flex flex-1 cursor-pointer items-center gap-2 font-semibold">
        <input type="checkbox" className="accent-tool-active" checked={enabled} onChange={() => updateTiles({enabled: !enabled})} />
        {s.tile}
      </label>
      {enabled && (["flipX","flipY"] as const).map(key => {
        const Icon = key === "flipX" ? FlipHorizontal : FlipVertical;
        const pressed = tiles.every(tile => tile[key]);
        return <button key={key} type="button" aria-label={s.transform[key]} title={s.transform[key]}
          aria-pressed={pressed} className="cursor-pointer text-control-muted aria-pressed:text-tool-active"
          onClick={() => updateTiles({[key]: !pressed})}><Icon size={15}/></button>;
      })}
    </div>
    {enabled && (["width","height","x","y"] as const).map(key => {
      const size = key === "width" || key === "height";
      const label = size ? STRINGS.layout[key] : s.tileOffset[key];
      return <div className="grid min-w-0 gap-1" key={key}>
        <span className="text-control-muted">{label}</span>
        <NumberField label={label} min={size ? .1 : -100000} max={100000}
          value={tiles[0][key]} mixed={tiles.some(tile => tile[key] !== tiles[0][key])}
          onCancel={() => dispatch(previewTiles(undefined))}
          onChange={(value, live) => updateTiles({[key]:value}, live)} />
      </div>;
    })}
  </section>;
}
