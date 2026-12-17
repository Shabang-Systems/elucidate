import { RotateCw, Contrast, MoveHorizontal, MoveVertical } from "lucide-react";
import { NumberField } from "../ui/number-field";
import { FontMenu } from "../ui/font-menu";
import { ColorField } from "../ui/color-field";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { assignField, field, properties } from "../../api/cels/values";
import { labelFor, limits, choices } from "../../api/cels/handles";
import { previewField } from "../../api/slides";
import { STRINGS } from "../../assets/strings.js";
import { useCel } from "./use-cel";
import { Diamond } from "./diamond";

export function Property({ id, path, commit }: { id: string; path: string; commit?: (value: number) => void }) {
  const dispatch = useAppDispatch();
  const { change } = useCel();
  const item = useAppSelector(state => state.slides.objects[id]);
  const slide = useAppSelector(state => state.slides.slides[id]);
  if (!item && !slide) return null;
  const label = labelFor(path);
  const current = item ? field(properties(item), path) : path === "opacity" ? slide.opacity ?? 1 : slide.background ?? "#FFFFFF";
  const value = Array.isArray(current) ? current[0] as number : current;
  const cancel = () => dispatch(previewField({ id, path, value: current }));
  const update = (next: number | string | boolean, live = false) => {
    const value = Array.isArray(current) ? current.map(() => next) : next;
    if (live) dispatch(previewField({ id, path, value }));
    else if (commit && typeof value === "number") commit(value);
    else {
      const patch = {};
      assignField(patch, path, value);
      if (item?.content.kind === "circle" && (path === "width" || path === "height")) Object.assign(patch, { width: value, height: value });
      change(id, patch);
    }
  };
  return <div className="flex min-w-0 items-center gap-1">
    <Diamond object={id} path={path} />
    {typeof value === "number" ?
      <NumericProperty path={path} value={value} update={update} /> :
      typeof value === "boolean" ? <label className="flex items-center gap-1">
        <input type="checkbox" checked={value} onChange={e => update(e.target.checked)} />{label}</label> :
      choices[path] ? <select className="control min-w-0" aria-label={label} title={label} value={String(value)}
        onChange={e => update(e.target.value)}>{Object.entries(choices[path]).map(([key, text]) =>
          <option key={key} value={key}>{text}</option>)}</select> :
      path === "style.typography.font" ? <FontMenu mixed={false} value={String(value)} onCancel={cancel}
        onPreview={name => update(name, true)} onChange={name => update(name)} /> :
      path === "content.text" ? <textarea className="control min-w-0 resize-none" key={String(value)}
        aria-label={label} defaultValue={String(value)} onBlur={e => { if (value !== e.target.value) update(e.target.value); }} /> :
      typeof value === "string" && value.startsWith("#") ?
        <ColorField label={label} value={value} colors={[]} onCancel={cancel} onChange={update} /> :
        <span className="truncate" title={label}>{label} · {String(value ?? "")}</span>}
  </div>;
}

type NumericProps = { path: string; value: number; mixed?: boolean; onCancel?: () => void; update: (n: number, live: boolean) => void };

export function NumericProperty({ path, value, mixed, onCancel, update }: NumericProps) {
  const label = labelFor(path);
  const opacity = path === "opacity";
  const scale = opacity || path.startsWith("content.nodes.") ? 100 : 1;
  const Icon = ({ rotation: RotateCw, opacity: Contrast, width: MoveHorizontal, height: MoveVertical } as Record<string, typeof RotateCw>)[path];
  const symbol = path.startsWith("content.nodes.") ? path.endsWith("x") ? STRINGS.animation.x : STRINGS.animation.y : <span className="block max-w-10 truncate" title={label}>{label}</span>;
  const [min, max] = limits(path);
  return <NumberField min={min * scale} max={max * scale} label={label} value={value * scale} mixed={mixed} onCancel={onCancel} onChange={(n, live) => update(n / scale, live)}
        icon={Icon ? <Icon size={13} /> : symbol}
        unit={scale === 100 ? STRINGS.properties.percent : path === "rotation" ? STRINGS.properties.degrees : undefined} />;
}
