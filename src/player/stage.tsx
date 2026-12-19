import { memo, useMemo } from "react";
import { intervalMotion } from "../api/cels/interval-motion";
import { playbackPose } from "./pose";
import type { Scene as Deck } from "../api/scene";
import { slideTransition } from "../components/cels/slide-transition";
import Scene from "../components/scene";
import type { Cue } from "./sequence";

type Props = { deck: Deck; cue: Cue; progress?: number };

export const Stage = memo(function Stage({ deck, cue, progress = 1 }: Props) {
  const { owner, index, link } = cue;
  const pose = useMemo(() => {
    const route = link && deck.animation?.slideLinks?.[link];
    const step = link && deck.animation?.transitions[link];
    const at = playbackPose(deck, cue, owner);
    const after = at();
    // A delayed cut can have a route without a transition record.
    if (route) {
      const source = { owner: route.from, index: deck.animation?.sequences[route.from]?.length ?? 0 };
      const before = playbackPose(deck, source, owner)();
      return { before, after, sample: step ? (t: number) => slideTransition(route, step, before, after, t) : undefined };
    }
    const before = index ? playbackPose(deck, { owner, index: index - 1 }, owner)() : [];
    const timing = intervalMotion(deck, cue, after);
    return { before, after, sample: (t: number) => ({
      sample: at(t),
      motion: { before, after, ...timing, progress: t },
    }) };
  }, [deck, cue, owner, index, link]);
  const waiting = cue.delay > 0 && progress === 0;
  const { x, y, width, height } = waiting ? pose.before[0] ?? deck.slides[owner] : deck.slides[owner];
  const frame = !waiting && progress < 1 ? pose.sample?.(progress) : undefined;
  return <div className="relative size-full overflow-hidden" data-stage={owner} data-index={index}>
    <svg className="size-full" viewBox={`${x} ${y} ${width} ${height}`} pointerEvents="none">
      <Scene ghost zoom={1} items={waiting ? pose.before : frame?.sample ?? pose.after}
        transition={frame?.motion} />
    </svg>
  </div>;
});
