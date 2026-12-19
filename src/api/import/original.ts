import { defaultJoin } from "../style";
import type { CellAddress } from "./table-grid";
import { writeNotes } from "./notes";
import { formula } from "./write-equation";
import { reflectedContent } from "../selection";
import { equivalent } from "../equivalent";
import type { EffectMap } from "./timing";
import { timingEdits, writeTiming } from "./write-timing";
import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Scene } from "../scene";
import { fullCircle } from "../arc";
import { arcPreset, writeShape, type Revision } from "./write-shape";
import { picturePlacement, placement, type Space } from "./placement";
import { slideEdits, writeSlide } from "./write-slide";
import { PictureParts } from "./write-pictures";
import { first, num, Parts } from "./xml";
import { JSZip } from "../../../vendor/export/pptxgen.mjs";

type Address = { inherited?: boolean | "background"; part: string; shape: string; cell?: CellAddress; space?: Space; effects?: EffectMap };
export type Addresses = Record<string,Address>;
type Metadata = { original: Scene; addresses: Addresses };
const preview = new Map<string,{source:File;metadata:Metadata}>();

// Reuse the original theme, masters, media, notes and timing graph when the
// slide structure still matches. Viewport and template edits are independent.
export async function archive(file: File, scene: Scene, addresses: Addresses) {
  const { alignment, library, ...original } = scene;
  const metadata = {original,addresses};
  if (!isTauri()) {
    preview.set(scene.order[0], { source: file, metadata: structuredClone(metadata) });
    return;
  }
  const index = new TextEncoder().encode(JSON.stringify(metadata));
  const payload = new Uint8Array(4+index.length+file.size);
  new DataView(payload.buffer).setUint32(0,index.length,true);
  payload.set(index,4);
  payload.set(new Uint8Array(await file.arrayBuffer()),4+index.length);
  await invoke("archive_presentation",payload);
}

type Layer = Scene["objects"][string];

function splitEnds({startCap, endCap, startCapSize, endCapSize, ...paint}: NonNullable<Layer["style"]>) {
  return { ends: {startCap, endCap, startCapSize, endCapSize}, paint };
}

function revise(change: Revision, address: Address, before: Layer, after: Layer) {
  const { x, y, width, height, rotation, content, style, ...rest } = after;
  const { x: ox, y: oy, width: ow, height: oh, rotation: angle, content: previous, style: saved, ...original } = before;
  if (content.kind === "image" && previous.kind === "image" && original.opacity !== rest.opacity) {
    change.pictureOpacity = rest.opacity ?? 1;
    delete original.opacity;
    delete rest.opacity;
  }
  if (!equivalent(original, rest)) return false;
  const corners = content.kind === "rectangle" || content.kind === "image";
  const side = Math.min(width, height);
  if (corners && (saved?.radius !== style?.radius || (style?.radius && side !== Math.min(ow, oh)))) {
    change.cornerRatio = side > 0 ? Math.min(.5, (style?.radius ?? 0) / side) : 0;
  }
  const math = content.kind === "math" && previous.kind === "math";
  if (math && (!equivalent(previous, content) || !equivalent(saved, style) || width !== ow || height !== oh)) {
    if (!style || !saved || !address.space || !equivalent({ ...saved, fill: style.fill }, style)) return false;
    const [a, b] = address.space.axes;
    change.equation = formula(content.source, after, Math.hypot(a, b), style.fill);
    if (!change.equation) return false;
  } else if (!equivalent(saved, style)) {
    if (!style || !saved || !address.space) return false;
    const [a, b] = address.space.axes;
    const scale = Math.hypot(a, b);
    if (!scale) return false;
    const { fill, stroke, strokeWidth, typography: type } = style;
    if (content.kind === "text" && type && saved.typography) {
      const { font, face, size, casing, underline, strikethrough, kerning, runs, align, vertical, lineHeight, letterSpacing, bullet, bulletGap, bulletFont, bulletAlign } = type;
      const editable = { ...saved.typography, font, face, size, casing, underline, strikethrough, kerning, runs, align, vertical, lineHeight, letterSpacing, bullet, bulletGap, bulletFont, bulletAlign };
      if (!equivalent({ ...saved, fill, stroke, strokeWidth }, { ...style, typography: saved.typography }) ||
          !equivalent(editable, { ...type, runs, underline, strikethrough, kerning, letterSpacing, bullet, bulletGap, bulletFont, bulletAlign })) return false;
      change.text = content.text;
      change.lettering = { fill, type, scale, previous: saved.typography };
      if (stroke !== saved.stroke || strokeWidth !== saved.strokeWidth ||
          [type, saved.typography].some(t => t.runs?.some(run => run.stroke || run.strokeWidth !== undefined))) {
        change.lettering.outline = { color: stroke, width: strokeWidth };
      }
    } else {
      if (!corners && content.kind !== "path" && content.kind !== "circle") return false;
      const expected = { ...saved, fill, stroke, strokeWidth, gradient: style.gradient };
      if (saved.strokeJoin !== style.strokeJoin || saved.miterLimit !== style.miterLimit) {
        change.join = { kind: style.strokeJoin ?? defaultJoin(content.kind), limit: style.miterLimit ?? 10 };
        if (style.strokeJoin) expected.strokeJoin = style.strokeJoin;
        else delete expected.strokeJoin;
        if (style.miterLimit) expected.miterLimit = style.miterLimit;
        else delete expected.miterLimit;
      }
      if (corners) {
        if ("radius" in style) expected.radius = style.radius;
        else delete expected.radius;
      }
      if (content.kind === "path" && !content.closed) {
        const prior = splitEnds(expected), current = splitEnds({ ...style, gradient: style.gradient });
        if (!equivalent(prior.paint, current.paint)) return false;
        if (!equivalent(prior.ends, current.ends)) change.ends = current.ends;
      } else if (!equivalent(expected, { ...style, gradient: style.gradient })) return false;
      if (saved.fill !== fill || !equivalent(saved.gradient, style.gradient)) {
        change.fill = fill;
        change.gradient = style.gradient;
      }
      if (saved.stroke !== stroke || (!saved.strokeWidth && strokeWidth)) change.stroke = stroke;
      if (saved.strokeWidth !== strokeWidth) change.weight = Math.round(strokeWidth / scale);
    }
  }
  if (!math && !equivalent(previous, content)) {
    const [a, b, c, d] = address.space?.axes ?? [1, 0, 0, 1];
    const reflected = a*d < b*c;
    if (previous.kind === "text" && content.kind === "text") {
      change.text = content.text;
      const type = style?.typography;
      if (style && type?.bullet && type.bullet !== "none" && address.space) {
        change.lettering ??= { type, previous: type, fill: style.fill, scale: Math.hypot(a, b) };
      }
    } else if (previous.kind === "image" && content.kind === "image") {
      if (content.shear || !address.space || previous.src !== content.src || !equivalent(previous.tile, content.tile) ||
          (content.tile?.enabled && !equivalent(previous.crop, content.crop))) return false;
      if (!equivalent(previous.crop, content.crop)) change.pictureCrop = content.crop ?? [0, 0, 0, 0];
      if (equivalent(previous.mirror, content.mirror) && previous.transpose === content.transpose &&
          equivalent([ox, oy, ow, oh, angle], [x, y, width, height, rotation])) return true;
      Object.assign(change, picturePlacement(placement(address.space, before, after), content, reflected));
      return true;
    } else if (previous.kind === "circle" && content.kind === "circle") {
      const local = reflectedContent(content, [false, reflected]);
      if (local.kind !== "circle") return false;
      change.arc = arcPreset(local.arc ?? fullCircle);
    } else if (previous.kind === "path" && content.kind === "path" && content.tool !== "line") {
      // The original parent still supplies its reflection on playback.
      const local = reflectedContent(content, [false, reflected]);
      if (local.kind !== "path") return false;
      change.curve = local;
    } else return false;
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
  const slides = slideEdits(original, scene, addresses);
  if (!slides) return;
  const timings = timingEdits(original.animation, scene.animation, addresses, original.order[original.order.length - 1], original.objects);
  if (!timings) return;
  const edits = new Map<string, Map<string, Revision>>();
  const members = new Map<string, string[]>();
  for (const id of original.objectOrder) {
    const address = addresses[id];
    if (address?.inherited || !scene.objects[id]) continue;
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
    const table = addresses[ids[0]].cell;
    const compound = !table && ids.filter(id => original.objects[id].content.kind === "path").length > 1;
    const native = !compound && ids.every(id => {
      const address = addresses[id], cell = address.cell;
      const before = original.objects[id], after = scene.objects[id];
      if (!cell) return revise(change, address, before, after);
      // All cells must agree on the same frame translation.
      const edit: Revision = { box: change.box };
      if (!revise(edit,address,before,after) || !edit.box || edit.ends || edit.curve || edit.equation) return false;
      if (before.width !== after.width || before.height !== after.height || (before.rotation ?? 0) !== (after.rotation ?? 0)) return false;
      change.box = edit.box;
      delete edit.box;
      const cells = change.cells ??= [];
      if (!Object.keys(edit).length) return true;
      if (cell.part === "fill" && (edit.weight !== undefined || edit.stroke)) return false;
      if (cell.part !== "fill" && edit.fill) return false;
      if (cell.part.startsWith("ln") && after.style && address.space) {
        const [a, b] = address.space.axes;
        edit.stroke = after.style.stroke;
        edit.weight = Math.round(after.style.strokeWidth / Math.hypot(a,b));
      }
      cells.push({ ...cell, change: edit });
      if (cell.opposite) cells.push({ ...cell.opposite, change: edit });
      return true;
    });
    // A single native preset cannot express independently edited faces.
    // Keep its shape ID on the replacement group so timing still targets it.
    if (!native) {
      if (!table && !compound) return;
      const patch = slides.get(part) ?? {};
      patch.replacements ??= new Map();
      patch.replacements.set(shape, ids.map(id => scene.objects[id]));
      slides.set(part,patch);
      continue;
    }
    const list = edits.get(part) ?? new Map<string, Revision>();
    const space = addresses[ids[0]].space;
    const initial = original.objects[ids[0]];
    if (space && equivalent(change.box, placement(space, initial, initial))) delete change.box;
    list.set(shape, change);
    edits.set(part, list);
  }
  const bytes = saved ? await saved.source.arrayBuffer() : await invoke<ArrayBuffer>("presentation_source",{metadata:false});
  if (!bytes.byteLength) return;
  if (!slides.size && !edits.size && !timings.size) return new Uint8Array(bytes);
  const zip = await JSZip.loadAsync(bytes);
  const parts = new Parts(zip);
  const pictures = new PictureParts(zip, parts);
  const scale = [...slides.values()].some(s => s.insertions?.length || s.replacements?.size)
    ? 1920 / num(first(await parts.xml(await parts.presentation()), "sldSz"), "cx", 12192000) : 1;
  for (const key of new Set([...slides.keys(), ...edits.keys(), ...timings.keys()])) {
    const doc = await parts.xml(key);
    const slide = slides.get(key);
    if (slide?.notes !== undefined) {
      await writeNotes(zip, parts, key, slide.notes);
      if (Object.keys(slide).length === 1 && !edits.has(key) && !timings.has(key)) continue;
    }
    if (slide && !writeSlide(doc, slide, scale, await pictures.attach(key, slide))) return;
    const timing = timings.get(key);
    if (timing && !writeTiming(doc, timing)) return;
    // AlternateContent repeats a shape ID in Choice and Fallback. Edit the
    // same branch we read, and keep both transforms aligned on a move.
    const pending = new Map(edits.get(key));
    for (const meta of Array.from(doc.getElementsByTagNameNS("*","cNvPr"))) {
      const id = meta.getAttribute("id") ?? "";
      const shape = meta.parentElement?.parentElement;
      const change = pending.get(id);
      if (!shape || !change) continue;
      const branch = shape.closest("Choice, Fallback");
      if (branch?.localName === "Fallback" && branch.parentElement?.querySelector("Choice")) continue;
      if (!writeShape(shape, change)) return;
      pending.delete(id);
      const alternate = branch?.parentElement;
      if (!branch || alternate?.localName !== "AlternateContent") continue;
      if (change.equation) alternate.replaceWith(...Array.from(branch.children));
      else if (change.box) {
        const fallback = Array.from(alternate.getElementsByTagNameNS("*","cNvPr"))
          .find(n => n !== meta && n.getAttribute("id") === id)?.parentElement?.parentElement;
        if (fallback && !writeShape(fallback, { box: change.box })) return;
      }
    }
    if (pending.size) return;
    zip.file(key,new XMLSerializer().serializeToString(doc));
  }
  const { writeFontParts } = await import("./font-parts");
  await writeFontParts(zip, parts, scene);
  return pictures.finish();
}
