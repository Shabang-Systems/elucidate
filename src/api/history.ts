import { authorEdit } from "./cels/edit";
import { rebaseAnimation } from "./cels/rebase";
import { animate, publish, seek, setDesk, selectAnimation, selectOwner, selectIndex, type Desk } from "./cels/studio";
import { browserEdit, type AuthorEdit } from "./cels/preview";
import { emptyAnimation } from "./animation";
import type { Alignment } from "./alignment";
import { createAction, isAnyOf, type Middleware } from "@reduxjs/toolkit";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { emptyScene, type Scene } from "./scene";
import { fitSlide, enterGroup, leaveGroup, editPath, editText, setSelection, clearObjectFocus, reportStorage, editScene, restoreScene, panBy, resetView, restoreCamera, slidesReducer, zoomAt, type Camera } from "./slides";
import { selectTreeRows, restoreTree, showTree, type Moment, type treeReducer } from "./tree";

type Navigation = "previous" | "next" | "read" | "undo" | "redo" | { type: "select"; id: number };
type Reply = { positions?: Desk["positions"]; issue: string | null; alignment: Alignment | null; scene: Scene | null; viewport: Camera; tree: Moment[] | null };
type Edit = ReturnType<typeof panBy | typeof zoomAt>;
const isEdit = isAnyOf(panBy, zoomAt);

export const preview = createAction<Edit>("history/preview");
export const finishGesture = createAction("history/finishGesture");
export const settled = createAction("history/settled");
export const beforeSelection = "elucidate:before-selection";
export const beforeHistory = "elucidate:before-history";
export const navigate = createAction<Navigation>("history/navigate");

type State = { studio: Desk; slides: ReturnType<typeof slidesReducer>; tree: ReturnType<typeof treeReducer> };

export const history: Middleware<object, State> = ({ dispatch, getState }) => {
  let gesture: Edit[] = [];
  let confirmed = slidesReducer(undefined, { type: "init" });
  let scene = emptyScene;
  let reconcileScene = false;
  let queue = Promise.resolve();
  let pending = 0;
  let saved: Desk["positions"] | undefined;

  // Rebase new input on the last Rust reply, even if it arrived during undo.
  const enqueue = (request: Navigation | "commit" | { type: "edit"; edit: AuthorEdit } | { type: "reset"; width: number }, edits: Edit[] = []) => {
    const { studio } = getState();
    const baseline = studio.base.animation ?? emptyAnimation;
    // Capture the playheads at input time, before the queue waits on disk.
    const view = { owner: selectOwner(getState()), positions: studio.positions };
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
        if ("edit" in command && command.edit.type === "animate" && baseline !== scene.animation) {
          command.edit = { type: "animate", animation: rebaseAnimation(baseline, command.edit.animation, scene.animation ?? emptyAnimation) };
        }
        const reply = await invoke<Reply>("document", {
          command: request === "commit" ? { type: request, viewport: { x, y, zoom } } : command,
          includeTree: state.tree.open,
          view: "edit" in command ? view : undefined,
        });
        if (!saved && reply.positions) {
          saved = reply.positions;
          dispatch(setDesk({ positions: saved }));
        }
        if (reply.issue !== getState().slides.storageIssue) dispatch(reportStorage(reply.issue));
        confirmed = slidesReducer(confirmed, restoreCamera(reply.viewport));
        if (reply.scene || "edit" in command) reconcileScene = true;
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
        if (getState().studio.enabled) dispatch(setDesk({ failed: true }));
        reconcileScene = true;
        scene = { ...scene };
      } finally {
        pending--;
        // A camera-only acknowledgement must not replace the displayed pose.
        // Carry any earlier scene reply through a backlog of later pans.
        if (!pending && reconcileScene) {
          reconcileScene = false;
          dispatch(publish(scene));
          if (getState().studio.pending) dispatch(setDesk({ pending: false }));
          // Keep the optimistic pose visible until useSheets samples the accepted keyframe.
          const data = scene.animation;
          if (!scene.order.length || (!selectOwner(getState()) && !Object.keys(data?.transitions ?? {}).length && !Object.keys(data?.introduced ?? {}).length)) {
            dispatch(restoreScene(scene));
          }
        }
        if (!pending && !gesture.length && !getState().studio.enabled) {
          const { x, y, zoom } = confirmed.viewport;
          const shown = getState().slides.viewport;
          if (shown.x !== x || shown.y !== y || shown.zoom !== zoom) dispatch(restoreCamera({ x, y, zoom }));
        }
      }
    });
  };

  const leavesSelection = isAnyOf(setSelection, clearObjectFocus, enterGroup, leaveGroup, seek);
  const endsGesture = isAnyOf(finishGesture, navigate, animate, editScene, resetView, panBy, zoomAt);
  return next => action => {
    // Toolbar buttons can replace the editor without a blur. Commit against
    // the outgoing playhead before any reducer changes the selection or pose.
    const editing = getState().slides.viewport.selection.editing;
    if (editing && (leavesSelection(action) || (editPath.match(action) && action.payload) ||
      (editText.match(action) && action.payload && action.payload !== editing) ||
      (setDesk.match(action) && ("enabled" in action.payload || action.payload.playing)))) {
      window.dispatchEvent(new Event(beforeSelection));
    }
    if (settled.match(action)) return queue;
    if (showTree.match(action)) {
      const result = next(action);
      if (action.payload) dispatch(navigate("read"));
      return result;
    }
    if (preview.match(action)) {
      if (isTauri() && !getState().studio.enabled) {
        // Translation deltas add. Preserve every zoom boundary and anchor
        // when replaying a long gesture over a delayed desktop reply.
        const previous = gesture[gesture.length - 1];
        if (panBy.match(previous) && panBy.match(action.payload)) {
          gesture[gesture.length - 1] = panBy({
            x: previous.payload.x + action.payload.payload.x,
            y: previous.payload.y + action.payload.payload.y,
          });
        } else gesture.push(action.payload);
      }
      return next(action.payload);
    }
    if (navigate.match(action) && action.payload !== "read") {
      // Finish local drafts synchronously so their edits enter the Rust queue before undo.
      window.dispatchEvent(new Event(beforeHistory));
      const focus = document.activeElement;
      if (focus instanceof HTMLElement && focus.closest("[data-properties], [data-rename]")) focus.blur();
      const { studio, slides } = getState();
      dispatch(clearObjectFocus());
      if (studio.enabled && slides.viewport.scope) dispatch(enterGroup(slides.viewport.scope));
      dispatch(setDesk({ draft: undefined, playing: false, progress: undefined, inspect: undefined }));
    }
    const state = getState();
    if (state.studio.enabled) {
      if (isEdit(action)) return next(action);
      if (resetView.match(action)) {
        const box = state.slides.slides[state.studio.slide];
        if (box) return next(restoreCamera(fitSlide(box, innerWidth, innerHeight)));
      }
    }
    const owner = selectOwner(state), index = selectIndex(state);
    let edit: AuthorEdit | undefined;
    if (animate.match(action)) edit = { type: "animate", animation: action.payload };
    if (editScene.match(action)) {
      if (state.studio.link) return;
      edit = authorEdit(action.payload, { owner, index }, state.studio);
      if (!edit) return;
      if (edit.type === "pose" && state.studio.draft?.owner === edit.owner && state.studio.draft.index === edit.index) edit.draft = state.studio.draft.id;
      if (state.studio.enabled && action.payload.type === "deleteItems") dispatch(setSelection([]));
    }
    if (isTauri() && endsGesture(action)) {
      if (gesture.length && !(navigate.match(action) && action.payload === "read")) {
        enqueue("commit", gesture);
        gesture = [];
      }
      if (navigate.match(action)) enqueue(action.payload);
      if (resetView.match(action)) enqueue({ type: "reset", width: action.payload });
      if (edit) {
        if (edit.type === "animate" || (edit.type === "pose" && edit.draft)) dispatch(setDesk({ pending: true }));
        enqueue({ type: "edit", edit });
      }
      if (isEdit(action)) enqueue("commit", [action]);
    }
    const hiding = edit?.type === "pose" && edit.edit.type === "deleteItems";
    const result = hiding ? action : next(action);
    if (state.studio.draft && selectOwner(getState()) !== owner) dispatch(setDesk({ draft: undefined }));
    if (edit?.type === "pose" && edit.draft) {
      const base = { ...state.studio.base, animation: selectAnimation(state) };
      dispatch(publish(isTauri() ? base : browserEdit(base, edit)));
    } else if (edit && (!isTauri() || edit.type === "animate")) {
      dispatch(publish(browserEdit(state.studio.base, edit, state.studio.positions, { owner, index })));
    }
    const { positions, progress } = getState().studio;
    if (saved && positions !== saved && progress === undefined) {
      saved = positions;
      queue = queue.then(async () => {
        try {
          await invoke("remember_playheads", { positions });
        } catch (error) {
          dispatch(reportStorage(String(error)));
          if (saved === positions) saved = { ...positions };
        }
      });
    }
    return result;
  };
};
