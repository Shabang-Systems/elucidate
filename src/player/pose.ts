import { poseTracks } from "../api/cels/pose-tracks";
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
    const pose = sample(progress);
    if (pose === base) pose.objects = { ...objects };
    for (const id of objectOrder) {
      const item = pose.objects[id];
      if (!item.frame) continue;
      const frame = pose.objects[item.frame];
      if (!frame) continue;
      // An exported group entrance hides the group itself. Keep each child's
      // own visibility so a hidden sibling stays hidden when the group appears.
      const hidden = frame.show === false && !visibilityGroups?.has(item.frame);
      if (hidden || (frame.opacity ?? 1) !== 1) {
        pose.objects[id] = { ...item, show: item.show !== false && !hidden,
          opacity: (frame.opacity ?? 1) * (item.opacity ?? 1) };
      }
    }
    return slidePose({ ...pose, slides: { ...pose.slides, [destination]: pose.slides[destination] ?? deck.slides[destination] } }, owner, destination, deck);
  };
}
