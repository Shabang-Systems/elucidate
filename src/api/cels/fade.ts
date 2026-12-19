import type { Item, SceneTransition } from "../../components/scene";
import type { Morph } from "../animation";
import { hasMoveContent } from "../morph/fragments";
import { linkProgress } from "./timing";

// Resolve one-sided transitions before the scene paints filters, glass and ink.
// An empty side contributes no geometry or styling, only zero opacity.
export function fadePose(from: Item, to: Item, transition: SceneTransition, morph?: Morph): Item | undefined {
  const change = transition.changes[to.id];
  const timing = transition.timings?.get(to.id);
  if (change?.emphasisTiming || change?.unlinked || timing?.flash || timing?.blinks || timing?.textSteps) return;
  const visibility = from.show === false || to.show === false || from.opacity === 0 || to.opacity === 0;
  const text = from.content?.kind === "text" && to.content?.kind === "text" &&
    (change?.paragraphs || from.content.text !== to.content.text);
  if (!visibility && !text && morph?.mode !== "move") return;
  const left = hasMoveContent(from), right = hasMoveContent(to);
  if (left === right) return;
  const effect = left ? change?.disappear : change?.appear;
  if (effect && effect !== "fade") return;
  // A hidden object can still have an authored transform or paint track.
  // Appearance applies the fade to that live pose. Empty text has no pose.
  if (!morph && change?.show !== undefined &&
      (change.motion || change.x !== undefined || change.y !== undefined || change.stretch || change.rotationTiming ||
       timing?.spin || timing?.rgb || timing?.hue !== undefined || timing?.temporaryOpacity !== undefined) &&
      hasMoveContent({ ...(left ? to : from), show: true })) return;
  const visible = left ? from : to;
  const progress = Math.max(0, Math.min(1, linkProgress(timing, transition.progress, transition.duration)));
  const opacity = (visible.opacity ?? 1) * (left ? 1 - progress : progress);
  return { ...visible, opacity, show: opacity > 0 };
}
