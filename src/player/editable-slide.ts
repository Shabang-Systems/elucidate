import { frameBuilds, frameGroup } from "./powerpoint-frames";
import { playbackPose } from "./pose";
import { defaultFrame } from "../api/style";
import { sourceMask } from "../api/media/pdf-mask-layout";
import { nativeBuilds, type Build } from "./powerpoint-builds";
import type { Item } from "../components/scene";
import type { Box, Scene } from "../api/scene";
import type { SlidePatch } from "../api/import/write-slide";
import { shapePlan } from "../api/import/insert-shape";

export type EditableSlide = { patch: SlidePatch; scale: number; builds?: Build[] };

// Playback has already resolved flex layout and inherited visibility. A native
// group can preserve those positions, but cannot clip its children to a frame.
export function presentationLayers(layers: Item[]): Item[] {
  const parents = new Map<string, string[]>();
  return layers.map(layer => {
    const frame = layer.content?.kind === "frame" ? layer.content.layout : undefined;
    if (!frame && !layer.frame) return layer;
    const parent = layer.frame ? parents.get(layer.frame) : [];
    if (!parent || frame?.clip) return layer;
    const groups = [...new Set([...parent, ...(layer.groups ?? [])])];
    const item = { ...layer, frame: undefined, groups };
    if (frame) {
      groups.push(frameGroup(layer.id));
      parents.set(layer.id, groups);
      item.content = { kind: "rectangle" };
      item.style = { ...(layer.style ?? defaultFrame), radius: frame.radius };
    }
    return item;
  });
}

// A frame and its descendants can share a visibility effect when no child
// needs an independent target inside that same PowerPoint group.
export function editableBuilds(deck: Scene, owner: string) {
  if (!deck.animation) return;
  const pose = playbackPose(deck, { owner, index: 0 }, owner);
  const initial = pose();
  const builds = nativeBuilds(deck.animation, owner, initial);
  if (!builds) return;
  const frames = new Set<string>();
  for (const { effects } of builds) for (const effect of effects) {
    if (deck.objects[effect.target]?.content.kind !== "frame") continue;
    if (effect.show === undefined) return;
    frames.add(effect.target);
    effect.group = frameGroup(effect.target);
  }
  const first = deck.slides[deck.order[0]];
  if (!frames.size) return editableSlide(presentationLayers(initial), first, builds);
  const local = pose(1, frames);
  const plan = frameBuilds(local, builds, frames);
  if (!plan) return;
  const { tracks, grouped } = plan;
  const layers = grouped.size === frames.size ? local : grouped.size ? pose(1, grouped) : initial;
  return editableSlide(presentationLayers(layers), first, tracks);
}

// Playback poses are in canvas coordinates. A PPTX uses one physical page
// size, with offsets measured from the top left of each slide.
export function editableSlide(layers: Item[], first: Pick<Box, "width" | "height">, builds?: Build[]): EditableSlide | undefined {
  const [page, ...objects] = layers;
  if (!page || page.kind !== "slide" || (page.opacity ?? 1) !== 1 ||
      Math.abs(page.width / page.height - first.width / first.height) > 1e-6) return;
  const scale = page.width / 12192000;
  const targets = new Set<string>();
  // PowerPoint skips effects aimed inside a group. Expose the targeted
  // member or subgroup at slide level without changing the editor hierarchy.
  const chains = new Map(objects.map(item => [item.id, item.groups ?? []]));
  const split = new Set<string>();
  const paragraphs = new Map<string, Set<number>>();
  for (const { effects } of builds ?? []) {
    for (const { target, paragraph, group } of effects) {
      targets.add(target);
      for (const ancestor of chains.get(target) ?? []) {
        if (ancestor === group) break;
        split.add(ancestor);
      }
      if (paragraph === undefined) continue;
      const rows = paragraphs.get(target) ?? new Set<number>();
      rows.add(paragraph);
      paragraphs.set(target, rows);
    }
  }
  const insertions = [];
  for (const layer of objects) {
    if (!targets.delete(layer.id) && (layer.show === false || layer.opacity === 0)) continue;
    if (!layer.content || sourceMask(layer)) return;
    const item = { ...layer, show: true, parent: page.id, content: layer.content, x: layer.x - page.x, y: layer.y - page.y };
    if (item.groups?.some(key => split.has(key))) item.groups = item.groups.filter(key => !split.has(key));
    const rows = paragraphs.get(layer.id);
    if (rows) {
      // Only the targeted rows have native timing. A permanently hidden
      // paragraph must never become visible when the mask is removed.
      if (item.content.kind !== "text" || item.paragraphs?.some((v, i) => v !== 1 && !rows.has(i))) return;
      delete item.paragraphs;
    }
    if (!shapePlan(item, scale)) return;
    insertions.push({ key: layer.id, item });
  }
  if (targets.size) return;
  return { scale, builds, patch: { name: page.name, background: page.background ?? (page.gradient ? "#FFFFFF" : undefined), gradient: page.gradient, insertions } };
}
