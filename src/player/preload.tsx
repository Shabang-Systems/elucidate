import { memo } from "react";
import { imageSources } from "../api/media/assets";
import type { Scene } from "../api/scene";
import { PreloadImage } from "../components/media/image";
import { successors } from "./sequence";

// Look past builds on the same page. Keep one more page warm than the presenter
// shows, so advancing also has the new preview ready.
export const Preload = memo(function Preload({ deck, owner, next }: {
  deck: Scene; owner: string; next?: string;
}) {
  const slides = new Set([owner]);
  for (const id of slides) {
    if (slides.size >= 3) break;
    const target = next && id === owner && next !== owner ? next :
      successors(deck, { owner: id, index: deck.animation?.sequences[id]?.length ?? 0 })[0]?.owner;
    if (target) slides.add(target);
  }
  const objects = Object.fromEntries([...slides].flatMap(id =>
    (deck.slides[id]?.children ?? []).map(key => [key, deck.objects[key]] as const)));
  const sources = imageSources({ objects, animation: deck.animation });
  for (const { content } of Object.values(objects)) {
    if (content.kind === "math" && content.artwork) sources.add(content.artwork.src);
  }
  return [...sources].map(src => <PreloadImage key={src} src={src}/>);
});
