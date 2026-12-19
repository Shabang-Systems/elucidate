import type { Scene } from "../../api/scene";
import { successors, type Cue } from "../sequence";
import { clipKey, type Film, type Picture, type Projector } from "./film";

const clipImages = new WeakMap<number[], Set<string>>();

// A jump only needs the settled pose. Forward playback also needs artwork
// present exclusively in intermediate frames, including outgoing images.
export function frameImages(film: Film, cue: Cue, motion = false) {
  const frames = film.clips[clipKey(cue)];
  const cached = motion && clipImages.get(frames);
  if (cached) return cached;
  const nodes = new Set(motion ? frames : [frames[frames.length - 1]]);
  const urls = new Set<string>();
  for (const id of nodes) {
    const node = film.nodes[id];
    if (typeof node === "string") continue;
    const href = node.attrs.href;
    if (href?.startsWith("image/")) urls.add(film.images[Number(href.slice(6))]);
    for (const child of node.children) nodes.add(child);
  }
  if (motion) clipImages.set(frames, urls);
  return urls;
}

export function prepareImages({ pictures }: Projector, urls: Set<string>) {
  const pending: Promise<void>[] = [];
  for (const url of urls) {
    let picture = pictures.get(url);
    if (!picture) {
      const image = new Image();
      image.src = url;
      const entry: Picture = { image };
      // WebKit can resample a cached SVG image differently on a second decode.
      if (!image.complete || !image.naturalWidth) {
        // A broken image must not stall the entire presentation.
        entry.pending = image.decode().catch(() => {}).finally(() => { delete entry.pending; });
      }
      pictures.set(url, entry);
      picture = entry;
    }
    if (picture.pending) pending.push(picture.pending);
  }
  if (pending.length) return Promise.all(pending);
}

// Keep both screens warm. The following cue will become the presenter's
// next preview, but a slow picture there must not delay the selected cue.
export function preparePlayback(projector: Projector, deck: Scene, current: Cue, next?: Cue) {
  const { film, pictures } = projector;
  const ahead = next && successors(deck, next)[0];
  const upcoming = next ? frameImages(film, next, true) : new Set<string>();
  const preview = ahead ? frameImages(film, ahead, true) : new Set<string>();
  const visible = frameImages(film, current, true);
  for (const url of pictures.keys()) {
    if (!visible.has(url) && !upcoming.has(url) && !preview.has(url)) pictures.delete(url);
  }
  const pending = prepareImages(projector, upcoming);
  void prepareImages(projector, preview);
  return pending;
}
