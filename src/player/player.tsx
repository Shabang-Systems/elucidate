import { presentationTitle } from "./title";
import { VideoControls, type Recording } from "./frames/video-controls";
import { SlideThumbnails } from "./slide-list";
import { beginning } from "./sequence";
import { Preload } from "./preload";
import { useCallback, useEffect, useState } from "react";
import { isTauri, invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { PanelsTopLeft, Presentation } from "lucide-react";
import { useDeckFonts } from "../api/media/use-deck-fonts";
import { missingFamily, useDocumentFonts } from "../api/media/document-fonts";
import { STRINGS } from "../assets/strings.js";
import type { Scene } from "../api/scene";
import { RecordingPresenter, type PresenterLayout } from "./presenter";
import { Audience } from "./audience";

const title = STRINGS.player.presenter;

export function Player({ deck, onExit, file }: { deck: Scene; file?: string; onExit?: () => void }) {
  const [layout, choose] = useState<PresenterLayout>("both");
  const [showNotes, setShowNotes] = useState(isTauri());
  const cue = beginning(deck);
  const cover = deck.slides[cue.owner];
  const deckTitle = presentationTitle(file);
  const name = cover?.name || deckTitle;
  useEffect(() => {
    if (file) document.title = deckTitle;
  }, [deckTitle, file]);
  const [recording, record] = useState<Recording>();
  const [playing, start] = useState(isTauri());
  const [popup, setPopup] = useState<Window | null>(null);
  useDeckFonts();
  const families = useDocumentFonts();
  useEffect(() => {
    if (!popup || popup.closed || !families.size) return;
    // Stylesheet cloning misses faces registered from PDF bytes. Fonts can
    // finish loading before or after the presenter window opens.
    const names = new Set([missingFamily]);
    for (const subsets of families.values()) for (const name of subsets) names.add(name);
    document.fonts.forEach(face => {
      if (names.has(face.family)) popup.document.fonts.add(face);
    });
  }, [popup, families]);
  const exit = useCallback(() => {
    const stop = performance.now();
    record(active => active && !active.stop ? {...active, stop} : active);
    start(false);
    if (popup && !popup.closed) popup.close();
    setPopup(null);
    if (isTauri()) void invoke("presenter_window", { open: false, title });
    else if (document.fullscreenElement) void document.exitFullscreen();
    onExit?.();
  }, [popup, onExit]);
  useEffect(() => {
    if (!isTauri()) return;
    const view = getCurrentWindow();
    const initial = view.isFullscreen();
    let active = true;
    void initial.then(full => { if (active && !full) void view.setFullscreen(true); });
    return () => {
      active = false;
      void initial.then(full => { if (!full) void view.setFullscreen(false); });
    };
  }, []);
  useEffect(() => {
    if (!popup) return;
    const closed = () => setPopup(null);
    popup.addEventListener("pagehide", closed);
    const close = () => popup.close();
    window.addEventListener("pagehide", close);
    return () => {
      popup.removeEventListener("pagehide", closed);
      window.removeEventListener("pagehide", close);
    };
  }, [popup]);
  const openPresenter = () => {
    const view = window.open("", "_blank", "popup,width=760,height=560");
    if (view) {
      view.document.title = file ? `${deckTitle} · ${title}` : title;
      for (const style of document.querySelectorAll("style,link[rel=stylesheet]")) view.document.head.append(style.cloneNode(true));
      setPopup(view);
    }
  };
  const launch = (recording: boolean) => {
    start(true);
    if (recording) {
      record({take: []});
      return;
    }
    openPresenter();
    if (document.fullscreenEnabled && !document.fullscreenElement && navigator.userActivation?.isActive)
      void document.documentElement.requestFullscreen().catch(() => {});
  };
  if (playing && recording) return <RecordingPresenter deck={deck} take={recording.take} layout={layout} showNotes={showNotes} exit={exit}/>;
  if (playing) return <>
    <Audience deck={deck} popup={popup} layout={layout} showNotes={showNotes} exit={exit}/>
    {!isTauri() && !popup && <button title={title} className="fixed bottom-3 left-3 z-50 rounded-md bg-black/60 p-2 text-white" onClick={openPresenter}>
      <PanelsTopLeft size={18}/>
    </button>}
  </>;
  return <main className="grid h-dvh place-items-center overflow-y-auto bg-canvas py-6">
    <Preload deck={deck} owner={cue.owner}/>
    <div className="grid w-[min(90vw,52rem)] grid-cols-1 items-center gap-6 text-tray-icon sm:grid-cols-[minmax(0,1fr)_20rem] sm:gap-10">
      <SlideThumbnails deck={deck}/>
      <section className="grid min-w-0 grid-cols-1 gap-5">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight wrap-anywhere">{name}</h1>
          {file && <div className="mt-1 truncate text-sm text-control-muted" title={file}>{file}</div>}
        </div>
        <fieldset className="min-w-0">
          <legend className="mb-2 text-xs font-medium text-control-muted">{STRINGS.player.presenterView}</legend>
          <div className="flex rounded-lg bg-tool-hover p-0.5">
            {(["current", "both", "next"] as const).map(value =>
              <button key={value} aria-pressed={layout === value} onClick={() => choose(value)}
                className="grow cursor-pointer rounded-md px-2 py-2 text-xs font-medium aria-pressed:bg-white aria-pressed:text-ocean aria-pressed:shadow-xs">
                {STRINGS.player[value]}
              </button>)}
          </div>
          {deck.order.some(id => deck.slides[id].notes?.trim()) &&
            <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-ocean" checked={showNotes}
                onChange={event => setShowNotes(event.target.checked)}/>
              {STRINGS.player.notes}
            </label>}
        </fieldset>
        <div className="grid gap-2">
          {!recording && <button className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-ocean px-4 py-2 text-white"
            onClick={() => launch(false)}><Presentation size={20}/>{STRINGS.player.present}</button>}
          <VideoControls recording={recording} name={file ? deckTitle : name}
            clear={() => record(undefined)} start={() => launch(true)}/>
        </div>
      </section>
    </div>
  </main>;
}
