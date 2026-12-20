import { libraryEdit } from "../templates";
import type { SceneEdit } from "../scene";
import type { AuthorEdit } from "./preview";
import { type Cursor, type Desk } from "./studio";

// Structural edits stay in Design. A pose records the resulting values, never a command to replay.
const designOnly = new Set(["transform", "stack", "group", "ungroup", "joinPaths", "duplicate", "moveSlide", "renameSlide"]);
export function authorEdit(edit: SceneEdit, { owner, index }: Cursor, studio: Desk): AuthorEdit | undefined {
  if ((edit.type === "paste" && edit.fragment.order.length > 0) || edit.type === "setNotes" || edit.type === "replaceFonts" || (libraryEdit(edit) && edit.type !== "applyTemplate")) return edit;
  if (studio.enabled && designOnly.has(edit.type)) return;
  if (owner && studio.enabled) {
    return { type: "pose", owner, index, edit };
  }
  return edit;
}
