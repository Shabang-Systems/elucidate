import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { configureStore } from "@reduxjs/toolkit";
import { useDispatch, useSelector } from "react-redux";
import { studioReducer } from "./cels/studio";
import { focusReducer } from "./focus";
import { history, navigate } from "./history";
import { treeReducer } from "./tree";
import { slidesReducer } from "./slides";

export const store = configureStore({
  middleware: defaults => defaults().concat(history),
  reducer: { studio: studioReducer, slides: slidesReducer, tree: treeReducer, focus: focusReducer },
});

if (isTauri()) {
  const reload = () => { store.dispatch(navigate("read")); };
  const subscription = listen("document-changed", reload);
  void subscription.catch(console.error).then(reload);
  import.meta.hot?.dispose(() => void subscription.then(stop => stop()));
}

export const useAppSelector = useSelector.withTypes<ReturnType<typeof store.getState>>();
export const useAppDispatch = useDispatch.withTypes<typeof store.dispatch>();
