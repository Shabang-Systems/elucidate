import { Preload } from "./preload";
import { useCallback, useEffect, useState } from "react";
import { isTauri, invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { PanelsTopLeft, Presentation } from "lucide-react";
import { useDeckFonts } from "../api/media/use-deck-fonts";
import { missingFamily, useDocumentFonts } from "../api/media/document-fonts";
import { STRINGS } from "../assets/strings.js";
import type { Scene } from "../api/scene";
import type { PresenterLayout } from "./presenter";
import { Audience } from "./audience";

const title = STRINGS.player.presenter;

export function Player({ deck, onExit, file }: { deck: Scene; file?: string; onExit?: () => void }) {
  const [layout, choose] = useState<PresenterLayout>("both");
  const name = deck.slides[deck.animation?.start ?? deck.order[0]]?.name || file?.replace(/\.(elucidation|html)$/i, "") || STRINGS.files.name;
  useEffect(() => {
    if (file) document.title = name;
  }, [name, file]);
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
      view.document.title = title;
      for (const style of document.querySelectorAll("style,link[rel=stylesheet]")) view.document.head.append(style.cloneNode(true));
      setPopup(view);
    }
  };
  if (playing) return <>
    <Audience deck={deck} popup={popup} layout={layout} exit={exit}/>
    {!isTauri() && !popup && <button title={title} className="fixed bottom-3 left-3 z-50 rounded-md bg-black/60 p-2 text-white" onClick={openPresenter}>
      <PanelsTopLeft size={18}/>
    </button>}
  </>;
  return <main className="grid h-dvh place-items-center bg-canvas">
    <Preload deck={deck} owner={deck.animation?.start ?? deck.order[0]}/>
    <section className="grid w-80 max-w-[90vw] gap-6 text-tray-icon">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight wrap-anywhere">{name}</h1>
        {file && <div className="mt-1 truncate text-sm text-control-muted" title={file}>{file}</div>}
      </div>
      <div className="flex rounded-lg bg-tool-hover p-0.5" role="group" aria-label={title}>
        {(["current", "both", "next"] as const).map(value =>
          <button key={value} aria-pressed={layout === value} onClick={() => choose(value)}
            className="grow cursor-pointer rounded-md px-2 py-2 text-xs font-medium aria-pressed:bg-white aria-pressed:text-ocean aria-pressed:shadow-xs">
            {STRINGS.player[value]}
          </button>)}
      </div>
    <button className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-ocean px-4 py-2 text-white"
      onClick={() => {
        // Opening the presenter cancels an active fullscreen session.
        // Start it first and request fullscreen if activation remains.
        openPresenter();
        start(true);
        if (document.fullscreenEnabled && !document.fullscreenElement && navigator.userActivation?.isActive)
          void document.documentElement.requestFullscreen().catch(() => {});
      }}><Presentation size={20}/>{STRINGS.player.present}</button>
    </section>
  </main>;
}
