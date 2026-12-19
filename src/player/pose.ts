import { inheritVisibility, slideTracks } from "../api/cels/pose-tracks";
import type { Scene } from "../api/scene";
import type { Cursor } from "../api/cels/studio";
import { slidePose } from "../components/cels/slide-transition";

export function playbackPose(deck: Scene, cursor: Cursor, destination: string) {
  const { owner } = cursor;
  const sample = slideTracks(deck, cursor);
  return (progress = 1, visibilityGroups?: ReadonlySet<string>) => {
    const pose = inheritVisibility(sample(progress), visibilityGroups);
    return slidePose({ ...pose, slides: { ...pose.slides, [destination]: pose.slides[destination] ?? deck.slides[destination] } }, owner, destination, deck);
  };
}
