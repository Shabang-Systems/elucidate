import type { SceneEdit } from "../scene";
import type { AuthorEdit } from "./preview";
import { position, type Cursor, type Desk } from "./studio";

// Structural edits stay in Design. A pose records the resulting values, never a command to replay.
const designOnly = new Set(["transform", "stack", "group", "ungroup", "joinPaths", "duplicate", "moveSlide", "renameSlide"]);
export function authorEdit(edit: SceneEdit, { owner, index }: Cursor, studio: Desk): AuthorEdit | undefined {
  if (studio.enabled && designOnly.has(edit.type)) return;
  if (owner && (studio.enabled || (edit.type === "addObject" && index > 0))) {
    return { type: "pose", owner, index, edit };
  }

  // Design shows each slide at its saved playhead. A base edit would be masked
  // by an inherited placement, even after reopening with no active timeline.
  const { animation, objects, objectOrder } = studio.base;
  if (!animation) return edit;
  let ids: string[];
  switch (edit.type) {
    case "moveObject": case "resizeObject": case "setPlacement": case "setPath":
      ids = [edit.id];
      break;
    case "moveObjects": case "transformSelection":
      ids = edit.ids;
      break;
    case "resizeGroup":
      ids = objectOrder.filter(id => objects[id].groups?.includes(edit.id));
      break;
    default: return edit;
  }
  const slide = objects[ids[0]]?.parent;
  if (!slide || ids.some(id => objects[id]?.parent !== slide)) return edit;
  const at = position(studio, slide);
  const keys = [slide, ...(animation.sequences[slide] ?? []).slice(0, at).map(frame => frame.id)];
  const fields = edit.type === "setPlacement" ? [edit.field] :
    edit.type === "transformSelection" && edit.field === "opacity" ? ["opacity"] :
    ["x", "y", "width", "height", "rotation"];
  const keyed = keys.some(key => {
    const changes = animation.transitions[key]?.changes;
    return changes && ids.some(id => changes[id] && fields.some(field => changes[id][field] !== undefined));
  });
  return keyed ? { type: "pose", owner: slide, index: at, edit } : edit;
}
