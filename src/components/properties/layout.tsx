import { Diamond } from "../cels/diamond";
import { Columns2, Rows2, CornerLeftUp, ArrowDown, ArrowRight, Link2, Unlink2 } from "lucide-react";
import { useState, useEffect } from "react";
import { frameChildren } from "../../api/frame";
import type { SpacingHint, Insets, Layout, LayoutEdit, Mode, Sizing } from "../../api/frame";
import { editScene, previewLayout, showSpacing, selectParentFrame } from "../../api/slides";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { SHORTCUTS } from "../../shotcuts.js";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { Segments } from "../ui/segments";

const s = STRINGS.layout;
type Update<T> = (patch: Partial<T>, preview?: boolean) => void;
type MeasureProps = { path: string; hint?: SpacingHint; label: string; value: number; min?: number; onChange: (n: number, live: boolean) => void };

function useSpacingHint(hint?: SpacingHint) {
  const dispatch = useAppDispatch();
  if (!hint) return {};
  return {
    onPointerEnter: () => dispatch(showSpacing(hint)),
    onPointerLeave: () => dispatch(showSpacing(null)),
  };
}

function Measure({ path, hint, label, value, min = 0, onChange }: MeasureProps) {
  const dispatch = useAppDispatch();
  return <div {...useSpacingHint(hint)} className="grid min-w-0 gap-1">
    <span className="flex items-center justify-between text-[11px] text-control-muted">{label}<Diamond path={path} /></span>
    <NumberField label={label} value={value} min={min} max={10000} onChange={onChange}
      onCancel={() => dispatch(previewLayout(null))} />
  </div>;
}

function Edges({ field, value, update }: { field: "padding" | "margin"; value: Insets; update: (value: Insets, live: boolean) => void }) {
  const label = s[field];
  const path = field === "margin" ? "sizing.margin" : "content.layout.padding";
  const [split, setSplit] = useState(() => new Set(value).size > 1);
  const separate = split || new Set(value).size > 1;
  return <div className="grid gap-1.5">
    <div {...useSpacingHint({ field })} className="flex items-center gap-2">
      <span className="flex-1 font-medium">{label}</span>
      {!separate && <Diamond path={path} />}
      <button type="button" title={separate ? s.link : s.unlink} aria-label={separate ? s.link : s.unlink}
        className="grid size-6 cursor-pointer place-items-center rounded text-control-muted hover:bg-control"
        onClick={() => {
          if (separate) update([value[0], value[0], value[0], value[0]], false);
          setSplit(!separate);
        }}>{separate ? <Unlink2 size={14} /> : <Link2 size={14} />}</button>
      {!separate && <div className="w-24"><NumberField label={label} min={0} max={10000} value={value[0]}
        onChange={(n, live) => update([n, n, n, n], live)} /></div>}
    </div>
    {separate && <div className="grid grid-cols-4 gap-1">
      {s.sides.map((side, i) => <Measure path={`${path}.${i}`} key={side} hint={{ field, side: i }} label={side} value={value[i]} onChange={(n, live) => {
        const copy: Insets = [...value];
        copy[i] = n;
        update(copy, live);
      }} />)}
    </div>}
  </div>;
}

function FrameFields({ id, value, update }: { id: string; value: Layout; update: Update<Layout> }) {
  const dispatch = useAppDispatch();
  const canEqualize = useAppSelector(({ slides }) => frameChildren(slides, id).length > 1);
  const row = value.direction === "row";
  const Icon = row ? Columns2 : Rows2;
  return <section className="grid gap-2" aria-label={s.title}>
    <div className="flex items-center gap-2">
      <h2 className="font-semibold">{s.title}</h2>
      <Segments label={s.direction} value={value.direction} options={{
        row: [s.row, <ArrowRight size={15} />], column: [s.column, <ArrowDown size={15} />],
      }} onChange={direction => update({ direction })} />
      <Diamond path="content.layout.direction" />
      <label className="flex items-center gap-1.5"><input type="checkbox" className="accent-tool-active"
        checked={value.wrap} onChange={e => update({ wrap: e.target.checked })} />{s.wrap}</label>
      <Diamond path="content.layout.wrap" />
    </div>
    <button type="button" disabled={!canEqualize}
      className="control flex cursor-pointer items-center justify-center gap-1.5 font-medium enabled:hover:bg-tool-hover disabled:cursor-default disabled:opacity-45"
      onClick={() => dispatch(editScene({ type: "equalizeChildren", id }))}>
      <Icon size={14} aria-hidden />{row ? s.equalWidths : s.equalHeights}
    </button>
    <div className="grid grid-cols-2 gap-1.5">
      {(["justify", "align"] as const).map(key => <div key={key} className="grid min-w-0 gap-1 text-[11px] text-control-muted">
        <span className="flex items-center justify-between">{s[key]}<Diamond path={`content.layout.${key}`} /></span>
        <select aria-label={s[key]} className="control w-full cursor-pointer text-xs text-tray-icon" value={value[key]}
          onChange={e => update({ [key]: e.target.value })}>
          {(["start", "center", "end", ...key === "align" ? ["stretch"] : ["spaceBetween", "spaceAround", "spaceEvenly"]] as Array<Layout["align" | "justify"]>)
            .map(option => <option key={option} value={option}>{s[option]}</option>)}
        </select>
      </div>)}
      {(["gapX", "gapY"] as const).map(key => <Measure path={`content.layout.${key}`} key={key} hint={{ field: key }} label={s[key]} value={value[key]}
        onChange={(n, live) => update({ [key]: n }, live)} />)}
    </div>
    <Edges field="padding" value={value.padding} update={(padding, live) => update({ padding }, live)} />
    <div className="grid grid-cols-2 items-end gap-1.5">
      <Measure path="content.layout.radius" label={s.radius} value={value.radius} onChange={(radius, live) => update({ radius }, live)} />
      <div className="flex h-7 items-center justify-between">
        <label className="flex items-center gap-1.5"><input type="checkbox" className="accent-tool-active"
          checked={value.clip} onChange={e => update({ clip: e.target.checked })} />{s.clip}</label>
        <Diamond path="content.layout.clip" />
      </div>
    </div>
  </section>;
}

function SizingFields({ value, update }: { value: Sizing; update: Update<Sizing> }) {
  return <section className="grid gap-2" aria-label={s.sizing}>
    <h2 className="font-semibold">{s.sizing}</h2>
    {(["width", "height"] as const).map(axis => {
      const basis = axis === "width" ? "basisWidth" : "basisHeight";
      return <div key={axis} className="grid grid-cols-[3.5rem_1fr] items-center gap-1.5">
        <span className="flex items-center justify-between">{s[axis]}<Diamond path={`sizing.${axis}`} /></span>
        <Segments<Mode> label={s[axis]} value={value[axis]} options={{
          fill: [s.fill, s.fill], hug: [s.hug, s.hug], fixed: [s.fixed, s.fixed],
        }} onChange={mode => update({ [axis]: mode })} />
        {value[axis] === "fixed" && <>
          <span className="justify-self-end"><Diamond path={`sizing.${basis}`} /></span>
          <NumberField label={s[axis]} min={1} max={10000}
            value={value[basis]} onChange={(n, live) => update({ [basis]: n }, live)} />
        </>}
      </div>;
    })}
    {(value.width === "fill" || value.height === "fill") && <Measure path="sizing.weight" label={s.weight} min={1} value={value.weight}
      onChange={(weight, live) => update({ weight }, live)} />}
    <Edges field="margin" value={value.margin} update={(margin, live) => update({ margin }, live)} />
  </section>;
}

export function LayoutFields({ id }: { id: string }) {
  const dispatch = useAppDispatch();
  useEffect(() => () => { dispatch(showSpacing(null)); }, [dispatch]);
  const object = useAppSelector(state => state.slides.objects[id]);
  const draft = useAppSelector(state => state.slides.viewport.layoutPreview);
  const layout = object.content.kind === "frame" ? object.content.layout : undefined;
  const sizing = object.sizing;
  const change = (edit: LayoutEdit, live = false) => {
    dispatch(previewLayout(live ? edit : null));
    if (!live) dispatch(editScene(edit));
  };
  return <>
    {object.frame && <button type="button" onClick={() => dispatch(selectParentFrame())}
      className="flex cursor-pointer items-center gap-1.5 rounded px-1 py-1 text-control-muted hover:bg-control hover:text-tray-icon">
      <CornerLeftUp size={14} />{s.parent}
      <kbd className="ml-auto font-sans font-semibold capitalize">{SHORTCUTS.views.editor.parentFrame}</kbd>
    </button>}
    {layout && <><FrameFields id={id} value={draft?.layout ?? layout}
      update={(patch, live) => change({ type: "setLayout", id, layout: { ...layout, ...patch } }, live)} />
      <hr className="border-control-edge" /></>}
    {sizing && <><SizingFields value={draft?.sizing ?? sizing}
      update={(patch, live) => change({ type: "setLayout", id, sizing: { ...sizing, ...patch } }, live)} />
      <hr className="border-control-edge" /></>}
  </>;
}
