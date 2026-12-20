import { resolvedFont, chosenFont, useDocumentFonts } from "../../api/media/document-fonts";
import { driveField } from "../../api/cels/drive";
import { connections } from "../../api/animation";
import { useContext } from "react";
import { setDesk } from "../../api/cels/studio";
import { WidgetContext } from "./widget-context";
import { RotateCw, Contrast, MoveHorizontal, MoveVertical } from "lucide-react";
import { NumberField } from "../ui/number-field";
import { FontMenu } from "../ui/font-menu";
import { ColorField } from "../ui/color-field";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { assignField, propertyValue } from "../../api/cels/values";
import { labelFor, limits, choices } from "../../api/cels/handles";
import { previewField } from "../../api/slides";
import { STRINGS } from "../../assets/strings.js";
import { useCel } from "./use-cel";
import { Lock, LockOpen } from "lucide-react";

export function Property({ id, path, commit }: { id: string; path: string; commit?: (value: number) => void }) {
  useDocumentFonts();
  const dispatch = useAppDispatch();
  const { change, data, owner, index } = useCel();
  const item = useAppSelector(state => state.slides.objects[id]);
  const slide = useAppSelector(state => state.slides.slides[id]);
  const points = useContext(WidgetContext);
  const widget = points.get(id);
  const links = widget ? connections(data,owner,index) : [];
  const linked = links.some(l => l.factor !== undefined && l.target === id && (l.targetProperty ?? l.property) === path);
  if (widget) return <div className="flex min-w-0 items-center gap-1">
    <PropertyLock path={path} locked={!!widget.locks[path]} linked={linked}
      toggle={()=>change(id,{...widget,locks:{...widget.locks,[path]:!widget.locks[path]}})} />
    <NumericProperty path={path} value={Number(widget[path])} onCancel={() => dispatch(setDesk({widgetDraft:undefined}))}
      update={(n, live) => {
        const driven = driveField(points,links,id,path,n);
        if (!driven) return;
        dispatch(setDesk({widgetDraft:live ? driven:undefined}));
        if (!live) change(driven.id, driven.value);
      }} />
  </div>;
  if (!item && !slide) return null;
  const label = labelFor(path);
  const current = item ? propertyValue(item, path) : path === "opacity" ? slide.opacity ?? 1 : slide.background ?? "#FFFFFF";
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
    {typeof value === "number" ?
      <NumericProperty path={path} value={value} update={update} /> :
      typeof value === "boolean" ? <label className="flex items-center gap-1">
        <input type="checkbox" checked={value} onChange={e => update(e.target.checked)} />{label}</label> :
      choices[path] ? <select className="control min-w-0" aria-label={label} title={label} value={String(value)}
        onChange={e => update(e.target.value)}>{Object.entries(choices[path]).map(([key, text]) =>
          <option key={key} value={key}>{text}</option>)}</select> :
      path === "style.typography.bulletFont" ? <FontMenu marker value={String(value ?? "")} onCancel={cancel}
        onPreview={name => update(name, true)} onChange={update} /> :
      path === "style.typography.font" ? <FontMenu mixed={false} value={item ? resolvedFont(item, String(value)) : String(value)} onCancel={cancel}
        onPreview={name => update(item ? chosenFont(item, name) : name, true)} onChange={name => update(item ? chosenFont(item, name) : name)} /> :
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
  const symbol = path.startsWith("content.nodes.") ? path.endsWith("x") ? STRINGS.animation.x : STRINGS.animation.y : <span className={path === "distance" ? "block" : "block max-w-10 truncate"} title={label}>{label}</span>;
  const [min, max] = limits(path);
  return <NumberField min={min * scale} max={max * scale} label={label} value={value * scale} mixed={mixed} onCancel={onCancel} onChange={(n, live) => update(n / scale, live)}
        icon={Icon ? <Icon size={13} /> : symbol}
        unit={scale === 100 ? STRINGS.properties.percent : path === "rotation" || path === "angle" ? STRINGS.properties.degrees : undefined} />;
}

export function PropertyLock({ path, locked, linked, toggle }: { path: string; locked: boolean; linked?: boolean; toggle: () => void }) {
  const action = locked ? STRINGS.animation.unlock : STRINGS.animation.lock;
  return <button type="button" disabled={linked} data-lock={path} aria-pressed={locked}
    title={action} aria-label={action+" "+labelFor(path)}
    className="grid size-6 shrink-0 cursor-pointer place-items-center rounded text-control-muted hover:bg-control aria-pressed:text-tool-active"
    onClick={toggle}>
    {locked ? <Lock size={13}/> : <LockOpen size={13}/>}
  </button>;
}
