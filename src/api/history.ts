import type { Alignment } from "./alignment";
import { createAction, isAnyOf, type Middleware } from "@reduxjs/toolkit";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { emptyScene, type Scene, type SceneEdit } from "./scene";
import { clearObjectFocus, reportStorage, editScene, restoreScene, panBy, resetView, restoreCamera, slidesReducer, zoomAt, type Camera } from "./slides";
import { selectTreeRows, restoreTree, showTree, type Moment, type treeReducer } from "./tree";

type Navigation = "previous" | "next" | "read" | "undo" | "redo" | { type: "select"; id: number };
type Reply = { issue: string | null; alignment: Alignment | null; scene: Scene | null; viewport: Camera; tree: Moment[] | null };
type Edit = ReturnType<typeof panBy | typeof zoomAt>;
const isEdit = isAnyOf(panBy, zoomAt);

export const preview = createAction<Edit>("history/preview");
export const finishGesture = createAction("history/finishGesture");
export const beforeHistory = "elucidate:before-history";
export const navigate = createAction<Navigation>("history/navigate");

type State = { tree: ReturnType<typeof treeReducer> };

export const history: Middleware<object, State> = ({ dispatch, getState }) => {
  let gesture: Edit[] = [];
  let confirmed = slidesReducer(undefined, { type: "init" });
  let scene = emptyScene;
  let queue = Promise.resolve();
  let pending = 0;

  // Rebase new input on the last Rust reply, even if it arrived during undo.
  const enqueue = (request: Navigation | "commit" | { type: "edit"; edit: SceneEdit } | { type: "reset"; width: number }, edits: Edit[] = []) => {
    pending++;
    queue = queue.then(async () => {
      const { x, y, zoom } = edits.reduce(slidesReducer, confirmed).viewport;
      const state = getState();
      try {
        if (request === "previous" || request === "next") {
          const rows = selectTreeRows(state);
          const index = rows.findIndex(row => state.tree.nodes[row.id].current);
          const target = rows[index + (request === "next" ? 1 : -1)];
          if (!target) return;
          request = { type: "select", id: target.id };
        }
        const command = typeof request === "object" ? request : { type: request };
        const reply = await invoke<Reply>("document", {
          command: request === "commit" ? { type: request, viewport: { x, y, zoom } } : command,
          includeTree: state.tree.open,
        });
        dispatch(reportStorage(reply.issue));
        confirmed = slidesReducer(confirmed, restoreCamera(reply.viewport));
        if (reply.scene) {
          const alignment = reply.alignment ?? undefined;
          if (alignment && scene.alignment) {
            for (const id of reply.scene.order) {
              alignment.slides[id] ??= scene.alignment.slides[id];
            }
          }
          scene = { ...reply.scene, alignment };
        }
        if (reply.tree) dispatch(restoreTree(reply.tree));
      } catch (error) {
        console.error(error);
      } finally {
        pending--;
        if (!pending) dispatch(restoreScene(scene));
        if (!pending && !gesture.length) {
          const { x, y, zoom } = confirmed.viewport;
          dispatch(restoreCamera({ x, y, zoom }));
        }
      }
    });
  };

  const endsGesture = isAnyOf(finishGesture, navigate, editScene, resetView, panBy, zoomAt);
  return next => action => {
    if (showTree.match(action)) {
      const result = next(action);
      if (action.payload) dispatch(navigate("read"));
      return result;
    }
    if (preview.match(action)) {
      if (isTauri()) gesture.push(action.payload);
      return next(action.payload);
    }
    if (navigate.match(action) && action.payload !== "read") {
      // Finish local drafts synchronously so their edits enter the Rust queue before undo.
      window.dispatchEvent(new Event(beforeHistory));
      const focus = document.activeElement;
      if (focus instanceof HTMLElement && focus.closest("[data-properties], [data-rename]")) focus.blur();
      dispatch(clearObjectFocus());
    }
    if (isTauri() && endsGesture(action)) {
      if (gesture.length) {
        enqueue("commit", gesture);
        gesture = [];
      }
      if (navigate.match(action)) enqueue(action.payload);
      if (resetView.match(action)) enqueue({ type: "reset", width: action.payload });
      if (editScene.match(action)) enqueue({ type: "edit", edit: action.payload });
      if (isEdit(action)) enqueue("commit", [action]);
    }
    return next(action);
  };
};
