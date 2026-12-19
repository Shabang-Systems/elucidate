import { STRINGS } from "../../assets/strings.js";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { finishGesture, settled } from "../history";
import { editScene, fitSlide, restoreCamera, setSelection } from "../slides";
import { store } from "../store";
import { importing } from "../workspace";
import { decodeDeck } from "./deck";

export async function chooseImport() {
  const { studio, workspace } = store.getState();
  if (
    studio.enabled ||
    workspace.presenting ||
    workspace.importing === "busy" ||
    document.querySelector("dialog[open]")
  )
    return;
  const { dispatch, getState } = store;
  dispatch(importing("busy"));
  try {
    let file: File | undefined;
    if (isTauri()) {
      const bytes = await invoke<ArrayBuffer>("choose_import", { label: STRINGS.files.import });
      if (!bytes.byteLength) return;
      file = new File([bytes], new Uint8Array(bytes)[0] === "%".charCodeAt(0) ? "import.pdf" : "import.pptx");
    } else {
      file = await new Promise<File | undefined>((resolve) => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".pdf,.pptx";
        input.onchange = () => resolve(input.files?.[0]);
        input.oncancel = () => resolve(undefined);
        input.click();
      });
      if (!file) return;
    }
    if (isTauri() && !getState().workspace.path) {
      await invoke("choose_decks", { create: true });
      if (!(await invoke("deck_path"))) return;
    }
    dispatch(finishGesture());
    await dispatch(settled());
    const base = getState().studio.base;
    const addresses = {};
    const edit = await decodeDeck(file, base, addresses);
    dispatch(editScene(edit));
    await dispatch(settled());
    const first = getState().slides.slides[edit.animation.start ?? edit.pages[0].id];
    if (!first) throw new Error("import_rejected");
    if (!base.order.length && !base.objectOrder.length && /\.pptx$/i.test(file.name)) {
      const { archive } = await import("./original");
      await archive(file, getState().studio.base, addresses);
    }
    dispatch(setSelection([]));
    dispatch(restoreCamera(fitSlide(first, innerWidth, innerHeight)));
  } catch (error) {
    console.error(error);
    dispatch(importing("failed"));
  } finally {
    if (getState().workspace.importing === "busy") dispatch(importing("idle"));
  }
}
