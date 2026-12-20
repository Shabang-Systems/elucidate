import { fitTemplateText } from "./template-text";
import { current, isDraft } from "@reduxjs/toolkit";
import { copyTracks } from "./cels/copy-tracks";
import { emptyAnimation, entrance, type Animation } from "./animation";
import { applyMeasuredStyle, savedStyle } from "./selection-style";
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
  | { type: "setDefaultTemplate"; pdfFont?: string; kind: string; name: string | null }
  | { type: "removeTemplate"; kind: string; name: string }
  | { type: "saveTemplate"; pdfFont?: string; id: string; name: string }
  | { type: "applyTemplate"; pdfFont?: string; id: string; name: string; size?: [number, number] };

export function libraryEdit(edit: SceneEdit): edit is LibraryEdit {
  return ["swatches", "setDefaultTemplate", "removeTemplate", "saveTemplate", "applyTemplate"].includes(edit.type);
}

export function templateKind(scene: Scene, id: string) {
  const content = scene.objects[id]?.content;
  return content?.kind === "path" ? content.tool : content?.kind ?? "slide";
}

export function withTemplateFont(template: Template, pdfFont?: string): Template {
  if (!pdfFont || template.kind !== "text") return template;
  const objects: Template["objects"] = template.objects.map(([id, object]) => {
    const style = object.style;
    if (id !== template.root || !object.pdf || !pdfFont.startsWith(`pdf:${object.pdf}#`) || !style?.typography)
      return [id, object];
    return [id, { ...object, style: { ...style, typography: { ...style.typography, font: pdfFont } } }];
  });
  return { ...template, objects };
}

export function editLibrary(scene: Scene, edit: LibraryEdit, keyed = false) {
  const library: Library = scene.library ??= { templates: [], swatches: [] };
  if (edit.type === "swatches") {
    library.swatches = edit.colors;
    return;
  }
  if (edit.type === "setDefaultTemplate") {
    if (edit.name) {
      (library.defaults ??= {})[edit.kind] = edit.name;
      if (edit.pdfFont) library.templates = library.templates.map(t =>
        t.kind === edit.kind && t.name === edit.name ? withTemplateFont(t, edit.pdfFont) : t);
    } else if (library.defaults) delete library.defaults[edit.kind];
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
    const source = isDraft(scene) ? current(scene) : scene;
    const ids = subtree(source, [edit.id]);
    const animation = kind === "slide" && source.animation ? structuredClone(emptyAnimation) : undefined;
    if (animation && source.animation) {
      const copies = new Map([...ids].map(key => [key, key]));
      for (const key of ids) for (const group of source.objects[key]?.groups ?? []) copies.set(group, group);
      copyTracks(source.animation, animation, copies);
    }
    const slide = kind === "slide" ? { ...source.slides[edit.id], notes: undefined } : undefined;
    const objects: Template["objects"] = source.objectOrder.filter(key => ids.has(key)).map(key => [key, source.objects[key]]);
    const template = structuredClone({ name, kind, animation, root: edit.id, slide, objects });
    library.templates.push(withTemplateFont(template, edit.pdfFont));
    return;
  }
  const t = library.templates.find(matches);
  if (!t) return;
  applyTemplate(scene, edit.id, withTemplateFont(t, edit.pdfFont), keyed, edit.size);
  const owner = scene.objects[edit.id]?.parent;
  if (kind !== "frame" || keyed || !owner) return;

  // The hover preview uses the captured pose directly. Committed copies
  // need the original slots because playback adds each ancestor's offset.
  const offsets = new Map<string, [number, number]>();
  for (const id of subtree(scene, [edit.id])) {
    if (id === edit.id) continue;
    const { frameOffset, stretch, show, paragraphs, reveal: _reveal, ...slot } = scene.objects[id];
    const [x, y] = (slot.frame && offsets.get(slot.frame)) || [0, 0];
    const dx = x + (frameOffset?.[0] ?? 0), dy = y + (frameOffset?.[1] ?? 0);
    offsets.set(id, [dx, dy]);
    scene.objects[id] = { ...slot, x: slot.x - dx, y: slot.y - dy };
    if (frameOffset || stretch || show === false || paragraphs?.length) {
      const opening = entrance(scene.animation ??= structuredClone(emptyAnimation), owner);
      const patch = opening.changes[id] ??= {};
      if (frameOffset) patch.frameOffset = frameOffset;
      if (stretch) patch.stretch = stretch;
      if (show === false) patch.show = false;
      if (paragraphs?.length) patch.paragraphs = paragraphs;
    }
  }
}

export function applyDefault(scene: Scene, id: string) {
  const name = scene.library?.defaults?.[templateKind(scene, id)];
  if (name) editLibrary(scene, { type: "applyTemplate", id, name });
}

// Also used for transient hover previews. Rust assigns the permanent UUIDs.
export function applyTemplate(scene: Scene, id: string, t: Template, keyed = false, size?: [number, number]) {
  const target = scene.objects[id];
  const slide = scene.slides[id];
  let dx = 0, dy = 0;
  if (slide && t.slide) {
    slide.background = t.slide.background ?? (keyed && slide.background != null ? "#FFFFFF" : undefined);
    slide.gradient = t.slide.gradient;
    slide.opacity = t.slide.opacity ?? (keyed && slide.opacity != null ? 1 : undefined);
  } else {
    const root = t.objects.find(([key]) => key === t.root)?.[1];
    if (!root || !target) return;
    const style = root.style ?? (keyed && target.style != null ? savedStyle(root) : undefined);
    applyMeasuredStyle(target, style && root.content.kind === "text" && target.content.kind === "text"
      ? fitTemplateText(style, root.content.text, target.content.text) : style, size);
    target.opacity = root.opacity ?? (keyed && target.opacity != null ? 1 : undefined);
    target.rotation = root.rotation ?? (keyed && target.rotation != null ? 0 : undefined);
    if (root.content.kind === "circle" || root.content.kind === "frame") target.content = root.content;
    if (root.content.kind !== "frame" || keyed) return;
    // Frame children are slide-local, even through several nested frames.
    dx = target.x - root.x;
    dy = target.y - root.y;
  }
  const removed = subtree(scene, [id]);
  removed.delete(id);
  if (!slide && target.parent && scene.animation?.transitions[target.parent]) {
    const opening = scene.animation.transitions[target.parent];
    for (const key of removed) delete opening.changes[key];
  }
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
  const children: string[] = [];
  for (const [key, object] of t.objects) {
    if (key === t.root) continue;
    const fresh = copy(key);
    scene.objects[fresh] = { ...object, x: object.x + dx, y: object.y + dy, parent,
      frame: object.frame ? copy(object.frame) : undefined, groups: object.groups?.map(copy) };
    children.push(fresh);
  }
  // Keep the subtree together, behind any foreground siblings.
  if (slide) scene.objectOrder.push(...children);
  else scene.objectOrder.splice(scene.objectOrder.indexOf(id) + 1, 0, ...children);
  if (page) page.children.splice(page.children.indexOf(id) + 1, 0, ...children);
  if (slide && t.animation) copyTracks(t.animation, scene.animation ??= structuredClone(emptyAnimation), ids);
}
