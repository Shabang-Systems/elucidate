import { Preload } from "./preload";
import { useCallback, useEffect, useState } from "react";
import { emitTo, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useAppSelector } from "../api/store";
import { useDeckFonts } from "../api/media/use-deck-fonts";
import { usePlayerKeys } from "./controls";
import { Stage } from "./stage";
import { Presenter } from "./presenter";
import type { Action, Monitor } from "./use-show";

export function DesktopPresenter() {
  const owner = getCurrentWindow().label.slice("presenter-".length);
  const deck = useAppSelector(state => state.studio.base);
  const [monitor, update] = useState<Monitor>();
  const send = useCallback((action: Action) => { void emitTo(owner, "show-action", action); }, [owner]);
  useDeckFonts();
  usePlayerKeys(send);
  useEffect(() => {
    const stop = listen<Monitor>("show-monitor", event => update(event.payload));
    void stop.then(() => emitTo(owner, "show-ready"));
    return () => { void stop.then(dispose => dispose()); };
  }, [owner]);
  return monitor && deck.slides[monitor.current.owner] && (!monitor.next || deck.slides[monitor.next.owner])
    ? <>
      <Preload deck={deck} owner={monitor.current.owner} next={monitor.next?.owner}/>
      <Presenter Stage={Stage} deck={deck} monitor={monitor} send={send}/>
    </> : null;
}
