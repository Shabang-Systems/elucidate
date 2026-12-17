import { invoke, isTauri } from "@tauri-apps/api/core";
import { finishGesture, settled } from "../history";
import { editScene, fitSlide, restoreCamera, setSelection } from "../slides";
import { store } from "../store";
import { importing } from "../workspace";
import { decodeDeck } from "./deck";

export function chooseImport() {
  const { studio, workspace } = store.getState();
  if (studio.enabled || workspace.presenting || workspace.importing === "busy" || document.querySelector("dialog[open]")) return;
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".pdf,.pptx";
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    const { dispatch, getState } = store;
    dispatch(importing("busy"));
    try {
      if (isTauri() && !getState().workspace.path) {
        await invoke("choose_decks", { create: true });
        if (!await invoke("deck_path")) return;
      }
      dispatch(finishGesture());
      await dispatch(settled());
      const edit = await decodeDeck(file, getState().studio.base);
      dispatch(editScene(edit));
      await dispatch(settled());
      const first = getState().slides.slides[edit.pages[0].id];
      if (!first) throw new Error("import_rejected");
      dispatch(setSelection([]));
      dispatch(restoreCamera(fitSlide(first, innerWidth, innerHeight)));
    } catch (error) {
      console.error(error);
      dispatch(importing("failed"));
    } finally {
      if (getState().workspace.importing === "busy") dispatch(importing("idle"));
    }
  };
  input.click();
}
