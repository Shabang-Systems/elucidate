import { subtree } from "../frame";
import { inheritVisibility, poseTracks } from "./pose-tracks";
import { TextEdit } from "./text-edit";
import { equivalent } from "../equivalent";
import { rebase } from "./design";
import { editLibrary, libraryEdit } from "../templates";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { emptyAnimation, entrance, type Animation } from "../animation";
import { editScene, type Scene, type SceneEdit } from "../scene";
import { changedFields, mergeFields, properties } from "./values";
import type { Cursor } from "./studio";

export function previewScene(base: Scene, cursor: Cursor, progress = 1, positions: Record<string, string> = {}): Scene {
  if (!base.animation) return base;
  return poseTracks(base, cursor, positions)(progress);
}

export function sample(base: Scene, cursor: Cursor, progress = 1, positions: Record<string, string> = {}): Promise<Scene> {
  if (!isTauri()) return Promise.resolve(inheritVisibility(previewScene(base, cursor, progress, positions)));
  return invoke<Scene>("evaluate_animation", { ...cursor, progress, positions });
}

export type AuthorEdit = SceneEdit | { type: "pose"; owner: string; index: number; edit: SceneEdit }
  | { type: "animate"; animation: Animation };

export function browserEdit(base: Scene, edit: AuthorEdit, positions: Record<string, string> = {}, cursor: Cursor = { owner: "", index: 0 }): Scene {
  if (edit.type === "animate") return { ...base, animation: edit.animation };
  const scene = structuredClone(base);
  if (edit.type === "saveTemplate" && !scene.slides[edit.id] && scene.animation) {
    // Match Rust's edit_visible. Capture the displayed subtree, keeping the
    // source scene and its earlier keyframes independent of the new template.
    const visible = previewScene(scene, cursor, 1, positions);
    editScene(visible, { payload: edit, type: "edit" });
    scene.library = visible.library;
    return scene;
  }
  if (edit.type !== "pose") {
    // Slide and frame templates replace a subtree. Leaf templates are
    // style edits relative to the pose currently visible in Design.
    const leafTemplate = edit.type === "applyTemplate" && scene.objects[edit.id] &&
      scene.objects[edit.id].content.kind !== "frame";
    if ((libraryEdit(edit) && !leafTemplate) || !scene.animation || (edit.type === "paste" && edit.fragment.order.length) || ["group", "ungroup", "stack", "deleteItems", "importSlides", "addSlide", "moveSlide", "renameSlide", "setNotes"].includes(edit.type)) {
      editScene(scene, { payload: edit, type: "edit" });
      return scene;
    }
    const translate = edit.type === "moveObject" || edit.type === "moveObjects" || edit.type === "arrange" ||
      (edit.type === "setPlacement" && (edit.field === "x" || edit.field === "y"));
    const animation = scene.animation;
    const before = previewScene(base, cursor, 1, positions);
    Object.assign(scene, structuredClone(before));
    scene.animation = animation;
    editScene(scene, { payload: edit, type: "edit" });
    if (edit.type === "moveObject") {
      const object = scene.objects[edit.id];
      const start = before.objects[edit.id];
      const frame = start?.frame && before.objects[start.frame];
      if (frame && object) {
        const slide = frame.parent && before.slides[frame.parent];
        const x = edit.pointer.x - (slide ? slide.x : 0);
        const y = edit.pointer.y - (slide ? slide.y : 0);
        if (edit.absolute || x < frame.x || x >= frame.x + frame.width || y < frame.y || y >= frame.y + frame.height) {
          const [dx, dy] = start.frameOffset ?? [0, 0];
          scene.objects[edit.id] = { ...base.objects[edit.id], parent: object.parent, frame: undefined,
            sizing: undefined, x: object.x - dx, y: object.y - dy, width: object.width, height: object.height };
        }
      }
    }
    // Give the solver a temporary driver. Only the resulting displacements persist.
    if (translate && Object.values(animation.transitions).some(t => Object.values(t.changes).some(p => p.widget === "handle"))) {
      const trial = structuredClone(animation);
      for (const [id, object] of Object.entries(scene.objects)) {
        const start = before.objects[id];
        if (!start || !object.parent || object.parent !== start.parent || start.frame || object.frame ||
            (object.x === start.x && object.y === start.y)) continue;
        const owner = object.groups?.includes(cursor.owner) ? cursor.owner : object.parent;
        const step = entrance(trial, positions[owner] || owner);
        step.changes[id] = mergeFields(step.changes[id] ?? {}, changedFields(start, object));
      }
      const solved = previewScene({ ...base, animation: trial }, cursor, 1, positions);
      for (const [id, object] of Object.entries(scene.objects)) {
        const end = solved.objects[id];
        if (end && end.parent === object.parent && !end.frame && !object.frame) {
          object.x = end.x;
          object.y = end.y;
        }
      }
    }
    for (const id of [...scene.order, ...scene.objectOrder]) {
      const object = scene.objects[id];
      const owner = object?.groups?.includes(cursor.owner) ? cursor.owner : object ? object.parent : id;
      if (!owner) continue;
      const start = before.objects[id];
      if (object && !start) {
        const key = animation.sequences[owner]?.find(f => f.id === positions[owner]);
        if (key) animation.introduced[id] = key.id;
        continue;
      }
      if (object && (object.parent !== start.parent || object.frame !== start.frame)) continue;
      const previous = start ?? before.slides[id];
      const current = object ?? scene.slides[id];
      if (JSON.stringify(previous) === JSON.stringify(current)) {
        if (object) scene.objects[id] = base.objects[id];
        else scene.slides[id] = base.slides[id];
        continue;
      }
      const prior = start ? properties(start) : { opacity: 1, ...previous };
      const after = object ? properties(object) : { opacity: 1, ...current };
      const original = base.objects[id]?.content;
      const priorRuns = start?.style?.typography?.runs ?? [];
      const nextRuns = object?.style?.typography?.runs ?? [];
      const editedRuns = !equivalent(priorRuns, nextRuns);
      const text = start?.content.kind === "text" && object?.content.kind === "text" && original?.kind === "text" &&
        (editedRuns || start.content.text !== object.content.text)
        ? new TextEdit(animation, id, original.text, start.content.text, object.content.text) : undefined;
      const formatting = text && start.content.kind === "text" && object.content.kind === "text" &&
        start.content.text === object.content.text;
      for (const [key, step] of Object.entries(animation.transitions)) {
        if (!step.changes[id]) continue;
        // Several builds can share the same style or clock until their wording diverges.
        if (text) step.changes[id] = structuredClone(step.changes[id]);
        const patch = step.changes[id];
        const runs = (patch.style as typeof object.style)?.typography?.runs;
        const match = text?.frames.has(key);
        rebase(patch, prior, after, true, "", formatting || match === false);
        if (text && match && formatting) {
          const type = (patch.style as typeof object.style)?.typography;
          if (type && runs) type.runs = text.format(runs, priorRuns, nextRuns);
          for (const hold of patch.timing?.runHolds ?? []) hold.runs = text.format(hold.runs, priorRuns, nextRuns);
        } else if (text && match) text.apply(patch, !editedRuns || !equivalent(runs, priorRuns));
      }
      if (object && (start !== base.objects[id] || text)) {
        const origin = structuredClone(properties(base.objects[id]));
        const runs = origin.style.typography?.runs;
        const match = start.content.kind === "text" && original?.kind === "text" && original.text === start.content.text;
        rebase(origin, prior, after, false, "", formatting || (!!text && !match));
        if (text && match && formatting && origin.style.typography) {
          origin.style.typography.runs = text.format(runs ?? [], priorRuns, nextRuns);
        } else if (text && match) text.apply(origin, !editedRuns || !equivalent(runs, priorRuns));
        scene.objects[id] = origin;
      } else if (!object && before.slides[id] !== base.slides[id]) {
        const origin = structuredClone({ opacity: 1, ...base.slides[id] });
        rebase(origin, prior, after, false);
        scene.slides[id] = origin;
      }
    }
    return scene;
  }
  const animation = scene.animation ??= structuredClone(emptyAnimation);
  const id = animation.sequences[edit.owner]?.[edit.index - 1]?.id ?? edit.owner;
  if (edit.edit.type === "paste") {
    editScene(scene, { payload: edit.edit, type: "edit" });
    const groups = Object.values(base.objects).find(o => o.groups?.includes(edit.owner))?.groups;
    for (const key of edit.edit.fragment.objectOrder) {
      const item = scene.objects[key];
      if (groups) scene.objects[key] = { ...item, groups: [...groups.slice(0, groups.indexOf(edit.owner)+1), ...item.groups ?? []] };
      if (edit.index && (groups || item.parent === edit.owner)) animation.introduced[key] = id;
    }
    return scene;
  }
  if (edit.edit.type === "importPdf") {
    editScene(scene, { payload: edit.edit, type: "edit" });
    if (edit.index) for (const page of edit.edit.pages) for (const item of page.items)
      if (scene.objects[item.id].parent === edit.owner) animation.introduced[item.id] = id;
    return scene;
  }
  if (edit.edit.type === "addObject") {
    editScene(scene, { payload: edit.edit, type: "edit" });
    if (edit.index) animation.introduced[edit.edit.id] = id;
    return scene;
  }
  if (edit.edit.type === "deleteItems") {
    const t = entrance(animation, id);
    for (const key of edit.edit.ids) if (base.objects[key]) (t.changes[key] ??= {}).show = false;
    return scene;
  }
  const before = previewScene(base, edit);
  const move = edit.edit;
  if (move.type === "moveObject" || move.type === "moveObjects") {
    const t = entrance(animation, id);
    const ids = move.type === "moveObject" ? [move.id] : move.ids;
    const moving = ids.length > 1 ? subtree(before, ids) : undefined;
    for (const key of ids) {
      const item = before.objects[key];
      if (!item || (item.frame && moving?.has(item.frame))) continue;
      const slide = item.parent ? before.slides[item.parent] : undefined;
      const dx = move.type === "moveObjects" ? move.delta.x : move.origin.x - (slide?.x ?? 0) - item.x;
      const dy = move.type === "moveObjects" ? move.delta.y : move.origin.y - (slide?.y ?? 0) - item.y;
      const patch = t.changes[key] ??= {};
      if (item.frame) {
        const [x, y] = item.frameOffset ?? [0, 0];
        patch.frameOffset = [x + dx, y + dy];
      } else {
        if (dx) patch.x = item.x + dx;
        if (dy) patch.y = item.y + dy;
      }
    }
    return scene;
  }
  const after = structuredClone(before);
  if (edit.edit.type === "applyTemplate") editLibrary(after, edit.edit, true);
  else editScene(after, { payload: edit.edit, type: "edit" });
  const t = entrance(animation, id);
  if (edit.edit.type === "applyTemplate") {
    const { owner, index } = edit;
    const tracks = after.animation;
    for (const key of after.objectOrder) {
      if (before.objects[key]) continue;
      const object = after.objects[key];
      scene.objects[key] = object;
      scene.objectOrder.push(key);
      scene.slides[owner].children.push(key);
      const start = tracks?.introduced[key] ?? (index ? id : undefined);
      if (start) animation.introduced[key] = start;
    }
    if (edit.edit.id === owner && tracks) {
      const frames = tracks.sequences[owner] ?? [];
      (animation.sequences[owner] ??= []).splice(index, 0, ...frames);
      for (const frame of frames) {
        const step = tracks.transitions[frame.id];
        if (step) animation.transitions[frame.id] = step;
      }
      for (const handle of tracks.handles) if (handle.owner === owner)
        animation.handles.push({ ...handle, start: handle.start === owner ? id : handle.start });
      const first = tracks.transitions[owner];
      if (first) {
        const opening = first.changes[owner];
        if (opening) {
          const slide = after.slides[owner];
          const { background, gradient, opacity } = mergeFields(slide, opening);
          Object.assign(slide, { background, gradient, opacity });
        }
        for (const [key, patch] of Object.entries(first.changes)) {
          t.changes[key] = mergeFields(t.changes[key] ?? {}, patch);
        }
        t.connect.push(...first.connect);
        t.disconnect.push(...first.disconnect);
        t.morphs.push(...first.morphs);
      }
    }
  }
  for (const key of [...before.order, ...before.objectOrder]) {
    const a = before.objects[key] ?? before.slides[key], b = after.objects[key] ?? after.slides[key];
    if (edit.edit.type === "applyTemplate" && !b) {
      (t.changes[key] ??= {}).show = false;
      continue;
    }
    if (!a || !b) continue;
    const delta = changedFields(a, b);
    if (Object.keys(delta).length) t.changes[key] = mergeFields(t.changes[key] ?? {}, delta);
  }
  return scene;
}
