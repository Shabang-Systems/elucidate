import { showDeck } from "./show-deck";
import { buildsLeft } from "./sequence";
import { TransitionStatus } from "./transition-status";
import { SlideList } from "./slide-list";
import { control, Transport } from "./transport";
import { Share, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useDeckFonts } from "../api/media/use-deck-fonts";
import { beforeHistory } from "../api/history";
import { editorCommand } from "../api/tool-menu";
import { chooseExport } from "../api/presentation";
import type { Scene } from "../api/scene";
import { editScene } from "../api/slides";
import { useAppDispatch, useAppSelector } from "../api/store";
import { STRINGS } from "../assets/strings.js";
import { useHotkeys } from "react-hotkeys-hook";
import { SHORTCUTS } from "../shotcuts.js";
import { usePlayerKeys } from "./controls";
import { Preload } from "./preload";
import { Stage } from "./stage";
import { useShow } from "./use-show";

const s = STRINGS.player;

type PracticeGuide = {
  step: "advance" | "export" | "done";
  setStep: (step: "export" | "done") => void;
};

export function Preview({deck: source, onExit, guide}: {deck: Scene; onExit: () => void; guide?: PracticeGuide}) {
  const deck = useMemo(() => showDeck(source), [source]);
  useDeckFonts();
  const dispatch = useAppDispatch();
  const start = useAppSelector(state => state.workspace.presenting);
  const [editing, setEditing] = useState(false);
  const [full, setFull] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const exit = useCallback(() => full ? setFull(false) : onExit(), [full, onExit]);
  const { monitor, progress, send } = useShow(deck, exit, {editing, start});
  const { current, next, options, canBack, black } = monitor;
  const id = current.owner;
  const slide = deck.slides[id];
  const field = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const saved = useRef(slide.notes ?? "");
  const save = useCallback(() => {
    window.clearTimeout(timer.current);
    const notes = field.current?.value;
    if (notes === undefined || notes === saved.current) return;
    saved.current = notes;
    dispatch(editScene({ type: "setNotes", id, notes }));
  }, [dispatch, id]);
  useEffect(() => {
    saved.current = slide.notes ?? "";
    if (field.current && document.activeElement !== field.current) field.current.value = saved.current;
  }, [slide.notes, id]);
  const close = useCallback(() => {
    save();
    onExit();
  }, [save, onExit]);
  useEffect(() => {
    const run = (event: Event) => {
      if ((event as CustomEvent).detail === "present") close();
    };
    window.addEventListener(editorCommand, run);
    window.addEventListener(beforeHistory, save);
    return () => {
      window.removeEventListener(editorCommand, run);
      window.removeEventListener(beforeHistory, save);
    };
  }, [save, close]);
  usePlayerKeys(send, window, !!guide);
  useHotkeys(SHORTCUTS.views.editor.present, close, {
    useKey: true, preventDefault: true, enableOnFormTags: ["textarea"],
    ignoreEventWhen: event => event.repeat || event.isComposing || event.defaultPrevented ||
      !!document.querySelector("dialog[open], :popover-open"),
  }, [close]);
  useEffect(() => {
    if (!full) return;
    if (!isTauri()) {
      const changed = () => { if (!document.fullscreenElement) setFull(false); };
      document.addEventListener("fullscreenchange", changed);
      return () => {
        document.removeEventListener("fullscreenchange", changed);
        if (document.fullscreenElement) void document.exitFullscreen();
      };
    }
    const view = getCurrentWindow();
    const initial = view.isFullscreen();
    let active = true;
    void initial.then(already => { if (active && !already) void view.setFullscreen(true); });
    return () => {
      active = false;
      void initial.then(already => { if (!already) void view.setFullscreen(false); });
    };
  }, [full]);
  useEffect(() => {
    if (guide?.step === "advance" && (current.index || current.owner !== deck.order[0]) && !monitor.running) guide.setStep("export");
  }, [guide, current.index, current.owner, deck.order, monitor.running]);
  const advance = guide?.step === "advance" && !current.index;
  const stage = <div data-gesture={advance ? "click" : undefined} className={black ? "size-full bg-black" : "size-full"}
    onClick={() => send("next")}
    onContextMenu={e => { e.preventDefault(); send("previous"); }}>
    {!black && <Stage deck={deck} cue={current} progress={progress}/>}
  </div>;
  return <main aria-label={s.preview} className={`${guide ? "h-full" : "h-dvh"} bg-canvas text-tray-icon`}>
    <Preload deck={deck} owner={id} next={next?.owner}/>
    {full ? <div className="fixed inset-0 z-50 bg-black">{stage}</div> :
      <div className="flex h-full">
        <SlideList Stage={Stage} deck={deck} current={id} send={send} defaultOpen/>
        <div className="grid h-full min-w-0 flex-1 px-[4%] grid-rows-[minmax(0,1fr)_auto_auto] gap-3 pb-5 pt-12">
          <div className="grid min-h-0 place-items-center [container-type:size]">
            <div className="bg-tray shadow-tray ring-1 ring-tray-edge" style={{
              aspectRatio: slide.width / slide.height, width: `min(100cqw, ${100*slide.width/slide.height}cqh)`,
            }}>{stage}</div>
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center text-xs font-medium">
            <div className="flex min-w-0 items-center gap-2">
              <TransitionStatus running={monitor.running} remaining={buildsLeft(deck, current)}/>
              <span className="truncate text-control-muted">{slide.name || STRINGS.editor.slide}</span>
            </div>
            <Transport slide={deck.order.indexOf(id)+1} count={deck.order.length} branches={options.length}
              canBack={canBack} canAdvance={!!next || progress !== 1} running={monitor.running} send={send}
              fullscreen={() => {
                if (!isTauri() && document.fullscreenEnabled) void document.documentElement.requestFullscreen().catch(() => {});
                setFull(true);
              }} />
            <div className="relative flex justify-end gap-1">
              <button className={control} title={s.export}
                data-guide={guide?.step === "export" ? "action" : undefined} onClick={e => {
                const box = e.currentTarget.getBoundingClientRect();
                if (!menu.current) return;
                menu.current.style.bottom = innerHeight - box.top + 4 + "px";
                menu.current.style.right = innerWidth - box.right + "px";
                menu.current.togglePopover();
                guide?.setStep("done");
              }}><Share/></button>
              <div popover="auto" ref={menu} className="m-0 left-auto top-auto w-32 rounded-xl border border-tray-edge bg-tray p-1 text-tray-icon shadow-tray">
                <ExportChoices disabled={!!guide} onSelect={format => { menu.current?.hidePopover(); chooseExport(format); }}/>
              </div>
              <button className={control} title={s.exit} onClick={close}><X/></button>
            </div>
          </div>
          <textarea key={id} ref={field} aria-label={s.notes} placeholder={s.notes} defaultValue={slide.notes}
            className="h-[clamp(50px,12dvh,140px)] w-full resize-none rounded-lg border border-tray-edge bg-tray p-3 transition-colors text-sm leading-relaxed outline-none focus:border-tool-active"
            onFocus={() => setEditing(true)} onBlur={() => { save(); setEditing(false); }}
            onKeyDown={e => { if (e.key === "Escape") e.currentTarget.blur(); }}
            onChange={() => { window.clearTimeout(timer.current); timer.current = window.setTimeout(save, 400); }}/>
        </div>
      </div>}
  </main>;
}

export function ExportChoices({ onSelect, disabled }: { disabled?: boolean; onSelect: (format: "html" | "pdf" | "pptx") => void }) {
  return <>
    {(["html","pdf","pptx"] as const).map(format => <button key={format} disabled={disabled} className="flex w-full cursor-pointer disabled:cursor-default items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-tool-hover focus-visible:bg-tool-hover"
      onClick={() => { onSelect(format); }}>
      {STRINGS.media[format]}
      {format === "html" && <span className="text-[11px] font-normal text-neutral-500">{s.best}</span>}
    </button>)}
  </>;
}
