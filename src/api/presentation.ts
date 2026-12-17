import { beforeHistory, finishGesture, settled } from "./history";
import { store } from "./store";
import { setDesk } from "./cels/studio";
import { deckName, present, exporting } from "./workspace";
import { exportDeck, type Format } from "../player/export";

export async function runPresentation(command: "present" | Format, builds = false) {
  const { workspace, slides } = store.getState();
  if (!slides.order.length || workspace.presenting || workspace.exporting === "busy" || document.querySelector("dialog[open]")) return;
  window.dispatchEvent(new Event(beforeHistory));
  store.dispatch(finishGesture());
  store.dispatch(setDesk({ playing: false, progress: undefined }));
  await store.dispatch(settled());
  const { studio } = store.getState();
  if (!studio.base.order.length) return;
  if (command === "present") return store.dispatch(present(true));
  store.dispatch(exporting("busy"));
  try {
    await exportDeck(studio.base, command, builds, workspace.path ? deckName(workspace.path) : undefined);
    store.dispatch(exporting("idle"));
  } catch (error) {
    console.error(error);
    store.dispatch(exporting("failed"));
  }
}
