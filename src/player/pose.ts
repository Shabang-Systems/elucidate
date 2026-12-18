import { inheritVisibility, poseTracks } from "../api/cels/pose-tracks";
import type { Scene } from "../api/scene";
import type { Cursor } from "../api/cels/studio";
import { slidePose } from "../components/cels/slide-transition";

// Keep the cost per animation tick proportional to the active artwork. A
// group runs on the slide clock, with its own changes relative to its origin.
export function playbackPose(deck: Scene, cursor: Cursor, destination: string) {
  const { owner } = cursor;
  const slide = deck.slides[owner];
  const objectOrder = deck.objectOrder.filter(key => deck.objects[key].parent === owner);
  const objects = Object.fromEntries(objectOrder.map(id => [id, deck.objects[id]]));
  const base = { ...deck, order: [owner], slides: { [owner]: slide }, objectOrder, objects };
  const sample = poseTracks(base, cursor);
  return (progress = 1, visibilityGroups?: ReadonlySet<string>) => {
    const pose = inheritVisibility(sample(progress), visibilityGroups);
    return slidePose({ ...pose, slides: { ...pose.slides, [destination]: pose.slides[destination] ?? deck.slides[destination] } }, owner, destination, deck);
  };
}
