import { rotateHue } from "./hue";
import { libraryEdit } from "../templates";
import { solveWidgets } from "./solve";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { emptyAnimation, entrance, type Animation } from "../animation";
import { editScene, type Scene, type SceneEdit } from "../scene";
import { changedFields, mergeFields, properties } from "./values";
import { linkProgress, linkTiming, playbackDuration } from "./timing";
import { groupCenters } from "./group-motion";
import { motionOffset, motionProgress } from "./motion";
import { interpolateLine } from "./line";
import type { Cursor } from "./studio";

// The browser-only canvas has no Tauri solver. Mirror the cel deltas locally.
export function previewScene(base: Scene, { owner, index }: Cursor, progress = 1, positions: Record<string, string> = {}, duration?: number): Scene {
  const data = base.animation;
  if (!data) return base;
  const slides = { ...base.slides }, objects = { ...base.objects };
  const all = new Set(Object.values(data.sequences).flatMap(list => list.map(f => f.id)));
  const ids = [owner, ...(data.sequences[owner] ?? []).slice(0, index).map(f => f.id)];
  const target = ids[index];
  const scopes = ids.map((_, at) => ({ owner, at }));
  for (const slide of base.order) {
    if (slide === owner) continue;
    const frames = data.sequences[slide] ?? [];
    const at = frames.findIndex(f => f.id === positions[slide]) + 1;
    const keys = [slide, ...frames.slice(0, at).map(f => f.id)];
    ids.push(...keys);
    scopes.push(...keys.map((_, at) => ({ owner: slide, at })));
  }
  for (const [id, intro] of Object.entries(data.introduced)) {
    if (objects[id] && all.has(intro)) objects[id] = { ...objects[id], show: false };
  }
  for (const [at,key] of ids.entries()) {
    const t = data.transitions[key];
    for (const [id, intro] of Object.entries(data.introduced)) {
      if (intro === key && objects[id]) objects[id] = { ...objects[id], show: true };
    }
    if (!t) continue;
    const raw = key === target ? progress : 1;
    const span = key === target ? duration ?? playbackDuration(t) : playbackDuration(t);
    const centers = groupCenters(objects, t, raw, span);
    for (const [id, { timing: _timing, rotationTiming, motion, unlinked, appear: _a, disappear: _d, ...change }] of Object.entries(t.changes)) {
      const waiting = _timing?.offset && raw < 1 && raw * span < _timing.offset;
      if (waiting && !rotationTiming) continue;
      const p = motionProgress(motion, linkProgress(linkTiming(t, id), raw, span));
      if (!rotationTiming && _timing?.autoReverse && !motion && p === 0) continue;
      if (unlinked && p !== 1) continue;
      if (slides[id]) slides[id] = { ...slides[id], ...mergeFields({ opacity: 1, ...slides[id] }, change, p) };
      if (!objects[id]) continue;
      const start = objects[id];
      const item = objects[id] = { ...start, ...mergeFields(properties(start), change, p, _timing?.rgb) };
      if (_timing?.hue && item.style && p > 0) {
        // Office's complementary presets both travel clockwise, even for a negative endpoint.
        const turn = ((_timing.hue + 360) % 360) * p;
        const { fill, stroke, typography } = item.style;
        item.style = { ...item.style, fill: rotateHue(fill, turn), stroke: rotateHue(stroke, turn) };
        if (typography?.runs) item.style.typography = { ...typography, runs: typography.runs.map(run =>
          run.fill ? { ...run, fill: rotateHue(run.fill, turn) } : run) };
      }
      if (_timing?.temporaryOpacity !== undefined && p > 0 && p < 1) {
        item.opacity = (start.opacity ?? 1) * _timing.temporaryOpacity;
      }
      if (p !== 0 && p !== 1 && start.content.kind === "path" && start.content.tool === "line") {
        const end = { ...start, ...mergeFields(properties(start), change) };
        Object.assign(item, interpolateLine(start, end, p));
      }
      if ((rotationTiming || _timing?.spin) && change.rotation !== undefined) {
        const from = start.rotation ?? 0;
        const turn = rotationTiming ? linkProgress(rotationTiming, raw, span) : p;
        item.rotation = from + (change.rotation - from) * turn;
      }
      const center = centers.get(id);
      if (center) {
        item.x = center.x - item.width / 2;
        item.y = center.y - item.height / 2;
      }
      if (motion && !waiting) {
        item.x += motionOffset(motion, p, "x");
        item.y += motionOffset(motion, p, "y");
      }
    }
    // As in Rust, a consuming link wins over an explicit Show on its source.
    for (const m of t.morphs) {
      if (objects[m.from] && !m.copy && m.to !== m.from) objects[m.from] = { ...objects[m.from], show: false };
      if (objects[m.to]) objects[m.to] = { ...objects[m.to], show: true };
    }
    solveWidgets(data, scopes[at].owner, scopes[at].at, objects, raw);
  }
  return { ...base, objects, slides, alignment: undefined };
}

export function sample(base: Scene, cursor: Cursor, progress = 1, positions: Record<string, string> = {}): Promise<Scene> {
  if (!isTauri()) return Promise.resolve(previewScene(base, cursor, progress, positions));
  return invoke<Scene>("evaluate_animation", { ...cursor, progress, positions });
}

export type AuthorEdit = SceneEdit | { type: "pose"; owner: string; index: number; edit: SceneEdit }
  | { type: "animate"; animation: Animation };

function translateAxis(data: Animation, id: string, axis: "x" | "y", origin: number, delta: number) {
  if (!delta) return origin;
  for (const step of Object.values(data.transitions)) {
    const patch = step.changes[id];
    if (typeof patch?.[axis] === "number") patch[axis] += delta;
  }
  return origin + delta;
}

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
    if (libraryEdit(edit) || !scene.animation || (edit.type === "paste" && edit.fragment.order.length) || ["group", "ungroup", "stack", "deleteItems", "importSlides", "addSlide", "moveSlide", "renameSlide", "setNotes"].includes(edit.type)) {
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
    // Give the solver a temporary driver. Only the resulting displacements persist.
    if (translate && Object.values(animation.transitions).some(t => Object.values(t.changes).some(p => p.widget === "handle"))) {
      const trial = structuredClone(animation);
      for (const [id, object] of Object.entries(scene.objects)) {
        const start = before.objects[id];
        if (!start || !object.parent || object.parent !== start.parent || object.frame ||
            (object.x === start.x && object.y === start.y)) continue;
        const owner = object.groups?.includes(cursor.owner) ? cursor.owner : object.parent;
        const step = entrance(trial, positions[owner] || owner);
        step.changes[id] = mergeFields(step.changes[id] ?? {}, changedFields(start, object));
      }
      const solved = previewScene({ ...base, animation: trial }, cursor, 1, positions);
      for (const [id, object] of Object.entries(scene.objects)) {
        const end = solved.objects[id];
        if (end && end.parent === object.parent && !object.frame) {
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
      if (translate && object && start && !object.frame && !start.frame && object.parent === start.parent) {
        const origin = base.objects[id];
        scene.objects[id] = {
          ...origin,
          x: translateAxis(animation, id, "x", origin.x, object.x - start.x),
          y: translateAxis(animation, id, "y", origin.y, object.y - start.y),
        };
        continue;
      }
      const initial = animation.transitions[owner]?.changes;
      const key = animation.sequences[owner]?.find(f => f.id === positions[owner])?.id ??
        (initial && (initial[id] || Object.values(initial).some(p => p.widget === "handle" && p.object === id)) ? owner : undefined);
      if (!key) continue;
      const previous = before.objects[id] ?? before.slides[id];
      if (!previous) {
        if (object && key !== owner) animation.introduced[id] = key;
        continue;
      }
      if (object && (object.parent !== before.objects[id].parent || object.frame !== before.objects[id].frame)) continue;
      const delta = changedFields(previous, object ?? scene.slides[id]);
      if (Object.keys(delta).length) {
        const t = entrance(animation, key);
        t.changes[id] = mergeFields(t.changes[id] ?? {}, delta);
      }
      if (object) scene.objects[id] = { ...base.objects[id], groups: object.groups };
      else scene.slides[id] = { ...base.slides[id], children: scene.slides[id].children };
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
  const after = structuredClone(before);
  editScene(after, { payload: edit.edit, type: "edit" });
  const t = entrance(animation, id);
  for (const key of [...before.order, ...before.objectOrder]) {
    const a = before.objects[key] ?? before.slides[key], b = after.objects[key] ?? after.slides[key];
    if (!a || !b) continue;
    const delta = changedFields(a, b);
    if (Object.keys(delta).length) t.changes[key] = mergeFields(t.changes[key] ?? {}, delta);
  }
  return scene;
}
