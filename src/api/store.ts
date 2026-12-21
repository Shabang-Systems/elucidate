import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { workspaceReducer, failed, opened } from "./workspace";
import { configureStore } from "@reduxjs/toolkit";
import { useDispatch, useSelector } from "react-redux";
import { studioReducer } from "./cels/studio";
import { focusReducer } from "./focus";
import { history, navigate } from "./history";
import { treeReducer } from "./tree";
import { slidesReducer } from "./slides";

export const reducers = { workspace: workspaceReducer, studio: studioReducer, slides: slidesReducer, tree: treeReducer, focus: focusReducer };

export const store = configureStore({
  middleware: defaults => defaults().concat(history),
  reducer: reducers,
});

export const renderingPreview = isTauri() && getCurrentWebviewWindow().label === "elucidator";

if (isTauri() && !renderingPreview) {
  const reload = () => { store.dispatch(navigate("read")); };
  const window = getCurrentWebviewWindow();
  const ready = (path: string | null) => {
    store.dispatch(opened(path));
    if (path) reload();
  };
  const subscriptions = Promise.all([
    window.listen("document-changed", reload),
    window.listen<string>("deck-open-failed", event => { store.dispatch(failed(event.payload)); }),
    window.listen<string>("deck-opened", event => ready(event.payload)),
  ]);
  void subscriptions.then(() => invoke<string | null>("deck_path")).then(ready);
  import.meta.hot?.dispose(() => void subscriptions.then(stops => stops.forEach(stop => stop())));
}

export const useAppSelector = useSelector.withTypes<ReturnType<typeof store.getState>>();
export const useAppDispatch = useDispatch.withTypes<typeof store.dispatch>();
