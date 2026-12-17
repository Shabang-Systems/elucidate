import { memo, useMemo } from "react";
import { intervalMotion } from "../api/cels/timing";
import { previewScene } from "../api/cels/preview";
import type { Scene as Deck } from "../api/scene";
import { slidePose, slideTransition } from "../components/cels/slide-transition";
import Scene from "../components/scene";
import type { Cue } from "./sequence";

type Props = { deck: Deck; cue: Cue; progress?: number };

export const Stage = memo(function Stage({ deck, cue, progress = 1 }: Props) {
  const { owner, index, link } = cue;
  const { x, y, width, height } = deck.slides[owner];
  const pose = useMemo(() => {
    const route = link && deck.animation?.slideLinks?.[link];
    const step = link && deck.animation?.transitions[link];
    const current = previewScene(deck, cue);
    const after = slidePose(current, owner, owner);
    if (route && step) {
      const source = { owner: route.from, index: deck.animation?.sequences[route.from]?.length ?? 0 };
      const before = slidePose(previewScene(deck, source), route.from, owner);
      return { after, sample: (t: number) => slideTransition(route, step, before, after, t) };
    }
    const before = index ? slidePose(previewScene(deck, { owner, index: index - 1 }), owner, owner) : [];
    const timing = intervalMotion(deck, cue, after);
    return { after, sample: (t: number) => ({
      sample: slidePose(previewScene(deck, cue, t), owner, owner),
      motion: { before, after, ...timing, progress: t },
    }) };
  }, [deck, cue, owner, index, link]);
  const frame = progress < 1 ? pose.sample(progress) : undefined;
  return <div className="relative size-full overflow-hidden" data-stage={owner} data-index={index}>
    <svg className="size-full" viewBox={`${x} ${y} ${width} ${height}`} pointerEvents="none">
      <Scene ghost zoom={1} items={frame?.sample ?? pose.after} transition={frame?.motion} />
    </svg>
  </div>;
});
