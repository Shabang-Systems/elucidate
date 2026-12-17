import { canvasPointer, visibleSlide } from "./visible-slide";
import { beforeHistory, finishGesture, settled } from "./history";
import { beginning } from "../player/sequence";
import { store } from "./store";
import { setDesk } from "./cels/studio";
import { isTauri } from "@tauri-apps/api/core";
import { deckName, present, exporting, exportOptions } from "./workspace";
import { exportDeck, type Format } from "../player/export";

export function chooseExport(format: Format) {
  if (format !== "html" && !(isTauri() && navigator.platform.startsWith("Mac"))) store.dispatch(exportOptions(format));
  else void runPresentation(format);
}

export async function runPresentation(command: "present" | Format, builds = false) {
  const { workspace, slides } = store.getState();
  if (!slides.order.length || (workspace.presenting && command === "present") || workspace.exporting === "busy" || document.querySelector("dialog[open]")) return;
  window.dispatchEvent(new Event(beforeHistory));
  store.dispatch(finishGesture());
  store.dispatch(setDesk({ playing: false, progress: undefined }));
  await store.dispatch(settled());
  const { studio, slides: current } = store.getState();
  if (!studio.base.order.length) return;
  if (command === "present") {
    const start = studio.enabled ? studio.slide : await visibleSlide(current, innerWidth, innerHeight, canvasPointer.current);
    return store.dispatch(present(start && studio.base.slides[start] ? start : beginning(studio.base).owner));
  }
  store.dispatch(exporting("busy"));
  try {
    await exportDeck(studio.base, command, builds, workspace.path ? deckName(workspace.path) : undefined);
    store.dispatch(exporting("idle"));
  } catch (error) {
    console.error(error);
    store.dispatch(exporting("failed"));
  }
}
