import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Scene } from "../scene";
import { writeShape, type Revision } from "./write-shape";
import { placement, type Space } from "./placement";
import { Parts } from "./xml";
import { JSZip } from "../../../vendor/export/pptxgen.mjs";

type Address = { part: string; shape: string; space?: Space };
export type Addresses = Record<string,Address>;
type Metadata = { original: Scene; addresses: Addresses };
const preview = new Map<string,{source:File;metadata:Metadata}>();

// Reuse the original theme, masters, media, notes and timing graph when the
// slide structure still matches. Viewport and template edits are independent.
export async function archive(file: File, scene: Scene, addresses: Addresses) {
  const { alignment, library, ...original } = scene;
  const metadata = {original,addresses};
  if (!isTauri()) {
    preview.set(scene.order[0],{source:file,metadata});
    return;
  }
  const index = new TextEncoder().encode(JSON.stringify(metadata));
  const payload = new Uint8Array(4+index.length+file.size);
  new DataView(payload.buffer).setUint32(0,index.length,true);
  payload.set(index,4);
  payload.set(new Uint8Array(await file.arrayBuffer()),4+index.length);
  await invoke("archive_presentation",payload);
}

function equivalent(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a-b)<1e-8;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const keys = Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwnProperty.call(b,k) &&
    equivalent(Reflect.get(a,k),Reflect.get(b,k)));
}

type Layer = Scene["objects"][string];


function revise(change: Revision, address: Address, before: Layer, after: Layer) {
  const { x, y, width, height, rotation, content, style, ...rest } = after;
  const { x: ox, y: oy, width: ow, height: oh, rotation: angle, content: previous, style: saved, ...original } = before;
  if (!equivalent(original, rest)) return false;
  if (!equivalent(saved, style)) {
    if (!style || !saved || !address.space) return false;
    const [a, b] = address.space.axes;
    const scale = Math.hypot(a, b);
    if (!scale) return false;
    const { fill, stroke, strokeWidth, typography: type } = style;
    if (content.kind === "text" && type && saved.typography) {
      const { font, face, size, underline, strikethrough, runs } = type;
      const editable = { ...saved.typography, font, face, size, underline, strikethrough, runs };
      if (!equivalent({ ...saved, fill }, { ...style, typography: saved.typography }) ||
          !equivalent(editable, { ...type, runs, underline, strikethrough })) return false;
      change.text = content.text;
      change.lettering = { fill, type, scale, font: font === saved.typography.font ? undefined : font };
    } else {
      if (!["rectangle", "path", "circle"].includes(content.kind) ||
          !equivalent({ ...saved, fill, stroke, strokeWidth }, style)) return false;
      if (saved.fill !== fill) change.fill = fill;
      if (saved.stroke !== stroke || (!saved.strokeWidth && strokeWidth)) change.stroke = stroke;
      if (saved.strokeWidth !== strokeWidth) change.weight = Math.round(strokeWidth / scale);
    }
  }
  if (!equivalent(previous, content)) {
    if (previous.kind !== "text" || content.kind !== "text") return false;
    change.text = content.text;
  }
  if (!address.space) return equivalent([ox, oy, ow, oh, angle], [x, y, width, height, rotation]);
  const box = placement(address.space, before, after);
  if (!Object.values(box).every(Number.isSafeInteger) || box.width < 0 || box.height < 0) return false;
  // A shape and its label may share one xfrm. Both must agree on the edit.
  if (change.box && !equivalent(change.box, box)) return false;
  change.box = box;
  return true;
}

export async function originalPresentation(scene: Scene) {
  const saved = preview.get(scene.order[0]);
  let metadata = saved?.metadata;
  if (isTauri()) {
    const bytes = await invoke<ArrayBuffer>("presentation_source",{metadata:true});
    if (!bytes.byteLength) return;
    metadata = JSON.parse(new TextDecoder().decode(bytes)) as Metadata;
  }
  if (!metadata) return;
  const {original,addresses}=metadata;
  if (!equivalent(original.order,scene.order) || !equivalent(original.slides,scene.slides) ||
      !equivalent(original.objectOrder,scene.objectOrder) || !equivalent(original.animation,scene.animation)) return;
  const edits = new Map<string, Map<string, Revision>>();
  const members = new Map<string, string[]>();
  for (const id of scene.objectOrder) {
    const address = addresses[id];
    if (!address) {
      if (!equivalent(original.objects[id], scene.objects[id])) return;
      continue;
    }
    const key = address.part + "#" + address.shape;
    const ids = members.get(key) ?? [];
    ids.push(id);
    members.set(key, ids);
  }
  for (const ids of members.values()) {
    if (ids.every(id => equivalent(original.objects[id], scene.objects[id]))) continue;
    const { part, shape } = addresses[ids[0]];
    const change: Revision = {};
    for (const id of ids) {
      if (!revise(change, addresses[id], original.objects[id], scene.objects[id])) return;
    }
    const space = addresses[ids[0]].space;
    const initial = original.objects[ids[0]];
    if (space && equivalent(change.box, placement(space, initial, initial))) delete change.box;
    const list = edits.get(part) ?? new Map<string, Revision>();
    list.set(shape, change);
    edits.set(part, list);
  }
  const bytes = saved ? await saved.source.arrayBuffer() : await invoke<ArrayBuffer>("presentation_source",{metadata:false});
  if (!bytes.byteLength) return;
  if (!edits.size) return new Uint8Array(bytes);
  const zip = await JSZip.loadAsync(bytes);
  const parts = new Parts(zip);
  for (const [key,changes] of edits) {
    const doc = await parts.xml(key);
    const shapes = new Map(Array.from(doc.getElementsByTagNameNS("*","cNvPr"), meta =>
      [meta.getAttribute("id"), meta.parentElement?.parentElement]));
    for (const [id, change] of changes) {
      const shape = shapes.get(id);
      if (!shape || !writeShape(shape, change)) return;
    }
    zip.file(key,new XMLSerializer().serializeToString(doc));
  }
  return zip.generateAsync({type:"uint8array",compression:"DEFLATE"});
}
