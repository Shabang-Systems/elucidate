import { createNextState } from "@reduxjs/toolkit";
import { Plus, Star, Trash2, X } from "lucide-react";
import { Tooltip } from "react-tooltip";
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { inheritVisibility } from "../api/cels/pose-tracks";
import { previewScene } from "../api/cels/preview";
import { selectIndex, selectOwner } from "../api/cels/studio";
import { useLayoutPreview } from "../views/Editor/useForecast";
import { subtree } from "../api/frame";
import { measureAutoText } from "./text-metrics";
import { savedStyle } from "../api/selection-style";
import { fitTemplateText, templatePdfFont } from "../api/template-text";
import { emptyScene } from "../api/scene";
import { editScene } from "../api/slides";
import { useAppDispatch, useAppSelector } from "../api/store";
import { useDocumentFonts } from "../api/media/document-fonts";
import { applyTemplate, templateKind, withTemplateFont } from "../api/templates";
import { showTemplates } from "../api/workspace";
import { STRINGS } from "../assets/strings.js";
import { SHORTCUTS } from "../shotcuts.js";
import { sceneItems } from "../views/Editor/layout";
import Scene from "./scene";
import { readSelection, writeSelection } from "./inline-editor";

const s = STRINGS.templates;

export function Templates({ id, onDismiss }: { id: string; onDismiss?: (accepted: boolean) => void }) {
  const tip = useId();
  const dispatch = useAppDispatch();
  const scene = useAppSelector(state => state.slides);
  const keyed = useAppSelector(state => state.studio.enabled);
  const dialog = useRef<HTMLDialogElement>(null);
  const origin = useRef<{ field: HTMLElement; start: number; end: number } | null>(null);
  const [query, search] = useState("");
  const [index, select] = useState(0);
  const kind = templateKind(scene, id);
  const name = query.trim();
  const matches = (scene.library?.templates ?? []).filter(t => t.kind === kind && t.name.toLowerCase().includes(name.toLowerCase()));
  const create = name && !matches.some(t => t.name.toLowerCase() === name.toLowerCase());
  const count = matches.length + Number(!!create);
  useDocumentFonts();
  const target = scene.objects[id];
  const selected = matches[index];
  const pdfFont = templatePdfFont(selected);
  const active = useMemo(() => selected && withTemplateFont(selected, pdfFont), [selected, pdfFont]);
  const defaultName = scene.library?.defaults?.[kind];
  const starred = !!active && active.name === defaultName;
  const hint = starred ? s.clearDefault : s.makeDefault;
  const toggleDefault = (template: typeof active) => dispatch(editScene({
    type: "setDefaultTemplate", kind, name: template.name === defaultName ? null : template.name,
    pdfFont: templatePdfFont(template),
  }));
  const owner = useAppSelector(selectOwner);
  const at = useAppSelector(selectIndex);
  const frame = useMemo(() => {
    if (active?.kind !== "frame") return;
    const edit = { type: "applyTemplate", id, name: active.name } as const;
    return keyed && owner ? { type: "pose" as const, owner, index: at, edit } : edit;
  }, [active, id, keyed, owner, at]);
  const layout = useLayoutPreview(frame);
  const sizeFor = (template: typeof active) => {
    if (target?.content.kind !== "text" || !target.content.autoSize || target.frame) return;
    const source = template.objects.find(([key]) => key === template.root)?.[1];
    if (source?.content.kind !== "text") return;
    return measureAutoText(target, fitTemplateText(savedStyle(source), source.content.text, target.content.text));
  };
  const preview = useMemo(() => {
    if (layout) return sceneItems({ ...layout, slides: scene.slides }, scene);
    if (active?.slide) {
      const page = { ...emptyScene, order: [id], slides: { [id]: { ...scene.slides[id], children: [] } } };
      const applied = createNextState(page, draft => applyTemplate(draft, id, active, keyed));
      const opening = previewScene(applied, { owner: id, index: 0 });
      return sceneItems(inheritVisibility(opening), scene);
    }
    const size = active && sizeFor(active);
    const pose = active ? createNextState(scene, draft => applyTemplate(draft, id, active, keyed, size)) : scene;
    const ids = subtree(pose, [id]);
    return sceneItems({ ...pose, order: pose.slides[id] ? [id] : [],
      objectOrder: pose.objectOrder.filter(key => ids.has(key)) }, scene);
  }, [scene, active, id, keyed, layout]);
  const root = preview.find(item => item.id === id);
  const close = (accepted = false) => {
    dialog.current?.close();
    dispatch(showTemplates(null));
    onDismiss?.(accepted);
    const saved = origin.current;
    if (saved?.field.isConnected) {
      saved.field.focus({ preventScroll: true });
      writeSelection(saved.field, saved.start, saved.end);
    }
  };
  const accept = (template?: typeof active) => {
    if (!template && !create) return;
    const face = templatePdfFont(template ?? target);
    dispatch(editScene(template ? { type: "applyTemplate", name: template.name, id, pdfFont: face,
      size: sizeFor(withTemplateFont(template, face)) }
      : { type: "saveTemplate", name, id, pdfFont: face }));
    close(true);
  };
  useLayoutEffect(() => {
    // The draft may repaint its spans on blur. Save text offsets before the
    // dialog takes focus so the selection survives replacement DOM nodes.
    const field = document.activeElement;
    if (field instanceof HTMLElement && field.isContentEditable && field.dataset.object === id) {
      const range = readSelection(field);
      if (range) origin.current = { field, ...range };
    }
    dialog.current?.showModal();
  }, [id]);
  useLayoutEffect(() => {
    dialog.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [index]);
  return <dialog data-templates="" ref={dialog} aria-label={s.title} onCancel={() => close()} onClick={e => { if (e.target === dialog.current) close(); }}
    className="m-auto w-[32rem] max-w-[92vw] rounded-xl border border-tray-edge bg-tray text-sm text-tray-icon shadow-tray backdrop:bg-black/10">
    <div className="flex items-center gap-2 border-b border-control-edge px-3 py-2">
      <input autoFocus role="combobox" aria-controls="templates" aria-expanded aria-label={s.title} placeholder={s.search}
        className="min-w-0 flex-1 font-semibold outline-none" value={query} onChange={e => { search(e.target.value); select(0); }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing || !count) return;
          const keys = SHORTCUTS.components.templates;
          if (e.key === keys.accept) accept(selected);
          else if (e.key === keys.next || e.key === keys.previous) select((index + (e.key === keys.next ? 1 : -1) + count) % count);
          else return;
          e.preventDefault();
        }}/>
      <button aria-label={STRINGS.sourceDialog.close} onClick={() => close()}><X size={16}/></button>
    </div>
    <div className="grid h-48 grid-cols-2">
      <div className="flex min-h-0 flex-col">
        <div id="templates" role="listbox" className="flex-1 overflow-auto p-1.5">
          {matches.map((t, i) => <div key={t.name} role="option" aria-selected={index === i} onPointerEnter={() => select(i)}
            className="group flex items-center rounded-md px-2 aria-selected:bg-control">
            <button className="flex-1 truncate py-1.5 text-left" onClick={() => accept(t)}>{t.name}</button>
            <button data-tooltip-id={tip} data-tooltip-content={t.name === defaultName ? s.clearDefault : s.makeDefault}
              aria-label={t.name === defaultName ? s.clearDefault : s.makeDefault} aria-pressed={t.name === defaultName}
              className="invisible grid size-7 place-items-center text-control-muted group-hover:visible group-focus-within:visible hover:text-tool-active aria-pressed:visible aria-pressed:text-tool-active"
              onClick={() => toggleDefault(t)}>
              <Star size={14} fill={t.name === defaultName ? "currentColor" : "none"}/>
            </button>
            <button className="invisible group-hover:visible group-focus-within:visible" aria-label={s.remove}
              onClick={() => { dispatch(editScene({ type: "removeTemplate", kind, name: t.name })); select(0); }}><Trash2 size={14}/></button>
          </div>)}
          {create && <button role="option" aria-selected={!active} onPointerEnter={() => select(matches.length)} onClick={() => accept()}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 aria-selected:bg-control"><Plus size={15}/><span className="truncate">{name}</span></button>}
        </div>
        <button type="button" aria-label={hint} data-tooltip-id={tip} data-tooltip-content={hint} aria-pressed={starred} disabled={!active}
          className="m-1.5 grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-control-muted enabled:hover:bg-control disabled:cursor-default disabled:opacity-30 aria-pressed:text-tool-active"
          onClick={() => toggleDefault(selected)}>
          <Star size={16} fill={starred ? "currentColor" : "none"}/>
        </button>
      </div>
      <div className="min-h-0 bg-control p-4">
        {root && <svg className="size-full" viewBox={`${root.x} ${root.y} ${root.width} ${root.height}`}><Scene items={preview} zoom={1} ghost /></svg>}
      </div>
    </div>
    <Tooltip id={tip} place="top-start" positionStrategy="fixed" delayShow={300} />
  </dialog>;
}
