import type { SceneEdit } from "../scene";
import type { AuthorEdit } from "./preview";
import type { Cursor } from "./studio";

// Structural edits stay in Design. A pose records the resulting values, never a command to replay.
const designOnly = new Set(["transform", "stack", "group", "ungroup", "joinPaths", "duplicate", "moveSlide", "renameSlide"]);
export function authorEdit(edit: SceneEdit, { owner, index }: Cursor, enabled: boolean): AuthorEdit | undefined {
  if (!owner) return edit;
  if (enabled && designOnly.has(edit.type)) return;
  if (enabled || (edit.type === "addObject" && index > 0)) return { type: "pose", owner, index, edit };
  return edit;
}
