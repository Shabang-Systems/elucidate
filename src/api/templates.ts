import { copyTracks } from "./cels/copy-tracks";
import { emptyAnimation, type Animation } from "./animation";
import { subtree } from "./frame";
import type { Scene, SceneEdit } from "./scene";

type Template = {
  name: string;
  kind: string;
  root: string;
  animation?: Animation;
  slide?: Scene["slides"][string] | null;
  objects: [string, Scene["objects"][string]][];
};
export type Library = { defaults?: Record<string, string>; templates: Template[]; swatches: string[] };
export type LibraryEdit =
  | { type: "swatches"; colors: string[] }
  | { type: "setDefaultTemplate"; kind: string; name: string | null }
  | { type: "removeTemplate"; kind: string; name: string }
  | { type: "saveTemplate" | "applyTemplate"; id: string; name: string };

export function libraryEdit(edit: SceneEdit): edit is LibraryEdit {
  return ["swatches", "setDefaultTemplate", "removeTemplate", "saveTemplate", "applyTemplate"].includes(edit.type);
}

export function templateKind(scene: Scene, id: string) {
  const content = scene.objects[id]?.content;
  return content?.kind === "path" ? content.tool : content?.kind ?? "slide";
}

export function editLibrary(scene: Scene, edit: LibraryEdit, keyed = false) {
  const library: Library = scene.library ??= { templates: [], swatches: [] };
  if (edit.type === "swatches") {
    library.swatches = edit.colors;
    return;
  }
  if (edit.type === "setDefaultTemplate") {
    if (edit.name) (library.defaults ??= {})[edit.kind] = edit.name;
    else if (library.defaults) delete library.defaults[edit.kind];
    return;
  }
  const kind = edit.type === "removeTemplate" ? edit.kind : templateKind(scene, edit.id);
  const { name } = edit;
  const matches = (t: Template) => t.kind === kind && t.name === name;
  if (edit.type !== "applyTemplate") {
    library.templates = library.templates.filter(t => !matches(t));
    if (edit.type === "removeTemplate") {
      if (library.defaults?.[kind] === name) delete library.defaults[kind];
      return;
    }
    const ids = subtree(scene, [edit.id]);
    const animation = kind === "slide" && scene.animation ? structuredClone(emptyAnimation) : undefined;
    if (animation && scene.animation) {
      const copies = new Map([...ids].map(key => [key, key]));
      for (const key of ids) for (const group of scene.objects[key]?.groups ?? []) copies.set(group, group);
      copyTracks(scene.animation, animation, copies);
    }
    library.templates.push({ name, kind, animation, root: edit.id, slide: kind === "slide" ? { ...scene.slides[edit.id], notes: undefined } : undefined,
      objects: scene.objectOrder.filter(key => ids.has(key)).map(key => [key, scene.objects[key]]) });
    return;
  }
  const t = library.templates.find(matches);
  if (t) applyTemplate(scene, edit.id, t, keyed);
}

export function applyDefault(scene: Scene, id: string) {
  const name = scene.library?.defaults?.[templateKind(scene, id)];
  if (name) editLibrary(scene, { type: "applyTemplate", id, name });
}

// Also used for transient hover previews. Rust assigns the permanent UUIDs.
export function applyTemplate(scene: Scene, id: string, t: Template, keyed = false) {
  const target = scene.objects[id];
  const slide = scene.slides[id];
  if (slide && t.slide) {
    slide.background = t.slide.background;
    slide.gradient = t.slide.gradient;
    slide.opacity = t.slide.opacity;
  } else {
    const root = t.objects.find(([key]) => key === t.root)?.[1];
    if (!root || !target) return;
    target.style = root.style;
    target.opacity = root.opacity;
    target.rotation = root.rotation;
    if (root.content.kind === "circle" || root.content.kind === "frame") target.content = root.content;
    if (root.content.kind !== "frame" || keyed) return;
  }
  const removed = subtree(scene, [id]);
  removed.delete(id);
  if (slide && scene.animation) {
    const data = scene.animation;
    const owners = new Set([id]);
    for (const key of removed) {
      delete data.introduced[key];
      scene.objects[key].groups?.forEach(group => owners.add(group));
    }
    for (const owner of owners) {
      for (const frame of data.sequences[owner] ?? []) delete data.transitions[frame.id];
      delete data.sequences[owner];
      delete data.transitions[owner];
    }
    data.handles = data.handles.filter(h => !owners.has(h.owner));
  }
  for (const key of removed) delete scene.objects[key];
  scene.objectOrder = scene.objectOrder.filter(key => !removed.has(key));
  scene.alignment = undefined;
  const parent = slide ? id : target.parent;
  const page = parent && scene.slides[parent];
  if (page) page.children = page.children.filter(key => !removed.has(key));
  const ids = new Map<string,string>([[t.root, id]]);
  const copy = (key: string) => {
    if (!ids.has(key)) ids.set(key, crypto.randomUUID());
    return ids.get(key)!;
  };
  for (const [key, object] of t.objects) {
    if (key === t.root) continue;
    const fresh = copy(key);
    scene.objects[fresh] = { ...object, parent, frame: object.frame ? copy(object.frame) : undefined, groups: object.groups?.map(copy) };
    scene.objectOrder.push(fresh);
    if (page) page.children.push(fresh);
  }
  if (slide && t.animation) copyTracks(t.animation, scene.animation ??= structuredClone(emptyAnimation), ids);
}
