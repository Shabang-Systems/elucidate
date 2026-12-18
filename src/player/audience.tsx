import type { Take } from "./frames/take";
import { Preload } from "./preload";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isTauri, invoke } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Maximize } from "lucide-react";
import type { Scene } from "../api/scene";
import { STRINGS } from "../assets/strings.js";
import { usePlayerKeys } from "./controls";
import { Presenter, type PresenterLayout } from "./presenter";
import { Stage } from "./stage";
import { useShow, type Action } from "./use-show";

type Props = { take?: Take; layout: PresenterLayout; deck: Scene; popup: Window | null; exit: () => void };

export function Audience({ deck, popup, exit, layout, take }: Props) {
  const { monitor, send, progress } = useShow(deck, exit, {take});
  const [full, fullscreen] = useState(!!document.fullscreenElement);
  const pending = useRef(!isTauri() && document.fullscreenEnabled && !full);
  useEffect(() => {
    const changed = () => {
      if (document.fullscreenElement) pending.current = false;
      fullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", changed);
    changed();
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  // Opening the presenter may consume the browser's activation. Only
  // the first audience advance should finish that fullscreen request.
  const audienceAction = useCallback((action: Action) => {
    if (pending.current && action === "next") {
      pending.current = false;
      if (!document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => {});
    }
    send(action);
  }, [send]);
  usePlayerKeys(audienceAction);
  usePlayerKeys(send, popup);
  const live = useRef({ monitor, send });
  live.current = { monitor, send };
  useEffect(() => {
    if (!isTauri()) return;
    const label = "presenter-" + getCurrentWindow().label;
    const stops = Promise.all([
      listen<Action>("show-action", event => live.current.send(event.payload)),
      listen("show-ready", () => void emitTo(label, "show-monitor", live.current.monitor)),
    ]);
    let active = true;
    void stops.then(() => { if (active) void invoke("presenter_window", { open: true, title: STRINGS.player.presenter }).catch(console.error); });
    return () => {
      active = false;
      void stops.then(dispose => dispose.forEach(stop => stop()));
    };
  }, []);
  useEffect(() => {
    if (isTauri()) void emitTo("presenter-" + getCurrentWindow().label, "show-monitor", monitor);
  }, [monitor]);
  return <>
    <Preload deck={deck} owner={monitor.current.owner} next={monitor.next?.owner}/>
    <main className="fixed inset-0 z-50 bg-black select-none" onClick={() => audienceAction("next")}
      onContextMenu={event => { event.preventDefault(); send("previous"); }}>
      <div className={monitor.black ? "invisible size-full" : "size-full"}>
        <Stage deck={deck} cue={monitor.current} progress={progress}/>
      </div>
      {!isTauri() && !full && document.fullscreenEnabled && <button title={STRINGS.player.fullscreen}
        className="absolute right-3 bottom-3 rounded bg-black/60 p-2 text-white opacity-60 hover:opacity-100 focus:opacity-100"
        onClick={e => { e.stopPropagation(); void document.documentElement.requestFullscreen().catch(console.error); }}><Maximize size={18}/></button>}
    </main>
    {popup && !popup.closed && createPortal(<Presenter recording={!!take} deck={deck} layout={layout} progress={progress} monitor={monitor} send={send}/>, popup.document.body)}
  </>;
}
