import { Ellipsis, Plus, Star, Trash2, X } from "lucide-react";
import { Tooltip } from "react-tooltip";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { TemplatePreview, templateSize } from "./template-preview";
import { templatePdfFont } from "../api/template-text";
import { editScene } from "../api/slides";
import { useAppDispatch, useAppSelector } from "../api/store";
import { templateKind, withTemplateFont } from "../api/templates";
import { showTemplates } from "../api/workspace";
import { STRINGS } from "../assets/strings.js";
import { SHORTCUTS } from "../shotcuts.js";
import { readSelection, writeSelection } from "./inline-editor";

const s = STRINGS.templates;

export function Templates({ id, onDismiss }: { id: string; onDismiss?: (accepted: boolean) => void }) {
  const tip = useId();
  const dispatch = useAppDispatch();
  const scene = useAppSelector(state => state.slides);
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const origin = useRef<{ field: HTMLElement; start: number; end: number } | null>(null);
  const [query, search] = useState("");
  const [index, select] = useState(0);
  const kind = templateKind(scene, id);
  const name = query.trim();
  const matches = (scene.library?.templates ?? []).filter(t => t.kind === kind && t.name.toLowerCase().includes(name.toLowerCase()));
  const create = name && !matches.some(t => t.name.toLowerCase() === name.toLowerCase());
  const count = matches.length + Number(!!create);
  const target = scene.objects[id];
  const selected = matches[index];
  const defaultName = scene.library?.defaults?.[kind];
  const starred = !!selected && selected.name === defaultName;
  const hint = starred ? s.clearDefault : s.makeDefault;
  const toggleDefault = (template: typeof selected) => dispatch(editScene({
    type: "setDefaultTemplate", kind, name: template.name === defaultName ? null : template.name,
    pdfFont: templatePdfFont(template),
  }));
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
  const accept = (template?: typeof selected) => {
    if (!template && !create) return;
    const face = templatePdfFont(template ?? target);
    dispatch(editScene(template ? { type: "applyTemplate", name: template.name, id, pdfFont: face,
      size: templateSize(target, withTemplateFont(template, face)) }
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

  return <dialog data-templates="" ref={dialog} aria-label={s.title} onCancel={() => close()} onClick={e => { if (e.target === dialog.current) close(); }}
    className="m-auto w-[32rem] max-w-[92vw] rounded-xl border border-tray-edge bg-tray text-sm text-tray-icon shadow-tray backdrop:bg-black/10">
    <div className="flex items-center gap-2 border-b border-control-edge px-3 py-2">
      <input autoFocus role="combobox" aria-controls="templates" aria-expanded aria-label={s.title} placeholder={s.search}
        aria-activedescendant={count ? `${tip}-${index}` : undefined}
        className="min-w-0 flex-1 font-semibold outline-none" value={query} onChange={e => {
          search(e.target.value);
          select(0);
          list.current?.scrollTo(0, 0);
        }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing || !count) return;
          const keys = SHORTCUTS.components.templates;
          if (e.key === keys.accept) accept(selected);
          else if (e.key === keys.next || e.key === keys.previous) {
            const next = (index + (e.key === keys.next ? 1 : -1) + count) % count;
            select(next);
            list.current?.children[next]?.scrollIntoView({ block: "nearest" });
          } else return;
          e.preventDefault();
        }}/>
      <button aria-label={STRINGS.sourceDialog.close} onClick={() => close()}><X size={16}/></button>
    </div>
    <div ref={list} id="templates" role="listbox" className="grid max-h-[min(60dvh,34rem)] gap-1 overflow-auto overscroll-contain p-1.5">
      {matches.map((t, i) => <div key={t.name} role="option" aria-selected={index === i}
        id={`${tip}-${i}`} onPointerMove={() => { if (i !== index) select(i); }}
        className="group relative min-w-0 rounded-lg border border-transparent p-1 aria-selected:border-scope-focus">
        <button className="block w-full cursor-pointer text-left" onFocus={() => select(i)} onClick={() => accept(t)}>
          <span className="flex h-8 items-center gap-2 px-2 pr-16 font-medium">
            <span className="truncate" title={t.name}>{t.name}</span>
          </span>
          <span className={`block w-full max-h-[45dvh] rounded-md bg-control p-3 ${scene.slides[id] ? "aspect-video" : "h-40"}`}>
            <TemplatePreview id={id} template={t} />
          </span>
        </button>
        <div className="absolute top-1.5 right-1.5 flex text-control-muted">
          <button data-tooltip-id={tip} data-tooltip-content={t.name === defaultName ? s.clearDefault : s.makeDefault}
            aria-label={t.name === defaultName ? s.clearDefault : s.makeDefault} aria-pressed={t.name === defaultName}
            className="invisible grid size-7 place-items-center group-hover:visible group-focus-within:visible hover:text-tool-active aria-pressed:visible aria-pressed:text-tool-active"
            onClick={() => toggleDefault(t)}>
            <Star size={14} fill={t.name === defaultName ? "currentColor" : "none"}/>
          </button>
          <button className="invisible grid size-7 place-items-center group-hover:visible group-focus-within:visible hover:text-crimson" aria-label={s.remove}
            onClick={() => {
              dispatch(editScene({ type: "removeTemplate", kind, name: t.name }));
              select(0);
              list.current?.scrollTo(0, 0);
            }}><Trash2 size={14}/></button>
        </div>
      </div>)}
      {(create || !count) && <button role="option" id={`${tip}-${matches.length}`} aria-selected={!selected}
        aria-label={name || s.search} onPointerMove={() => select(matches.length)} onFocus={() => select(matches.length)}
        className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 aria-selected:bg-control"
        onClick={() => name ? accept() : dialog.current?.querySelector("input")?.focus()}>
        <Plus size={15} className="shrink-0"/>
        {name ? <span className="truncate">{name}</span> : <Ellipsis size={16}/>}
      </button>}
    </div>
    {matches.length > 0 && <button type="button" aria-label={hint} data-tooltip-id={tip} data-tooltip-content={hint} aria-pressed={starred} disabled={!selected}
      className="m-1.5 grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-control-muted enabled:hover:bg-control disabled:cursor-default disabled:opacity-30 aria-pressed:text-tool-active"
      onClick={() => toggleDefault(selected)}>
      <Star size={16} fill={starred ? "currentColor" : "none"}/>
    </button>}
    <Tooltip id={tip} place="top-start" positionStrategy="fixed" delayShow={300} />
  </dialog>;
}
