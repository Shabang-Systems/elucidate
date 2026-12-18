import { Recorded, clipKey } from "./frames/film";
import { RecordedFrame } from "./frames/playback";
import { memo, useContext, useMemo } from "react";
import { intervalMotion } from "../api/cels/timing";
import { playbackPose } from "./pose";
import type { Scene as Deck } from "../api/scene";
import { slideTransition } from "../components/cels/slide-transition";
import Scene from "../components/scene";
import type { Cue } from "./sequence";

type Props = { deck: Deck; cue: Cue; progress?: number };

export const Stage = memo(function Stage({ deck, cue, progress = 1 }: Props) {
  const projector = useContext(Recorded);
  if (!projector) return <LiveStage deck={deck} cue={cue} progress={progress}/>;
  const frames = projector.film.clips[clipKey(cue)];
  const { width, height } = deck.slides[cue.owner];
  return <RecordedFrame projector={projector} frames={frames} progress={progress} width={width} height={height}/>;
});

function LiveStage({ deck, cue, progress = 1 }: Props) {
  const { owner, index, link } = cue;
  const { x, y, width, height } = deck.slides[owner];
  const pose = useMemo(() => {
    const route = link && deck.animation?.slideLinks?.[link];
    const step = link && deck.animation?.transitions[link];
    const at = playbackPose(deck, cue, owner);
    const after = at();
    if (route && step) {
      const source = { owner: route.from, index: deck.animation?.sequences[route.from]?.length ?? 0 };
      const before = playbackPose(deck, source, owner)();
      return { after, sample: (t: number) => slideTransition(route, step, before, after, t) };
    }
    const before = index ? playbackPose(deck, { owner, index: index - 1 }, owner)() : [];
    const timing = intervalMotion(deck, cue, after);
    return { after, sample: (t: number) => ({
      sample: at(t),
      motion: { before, after, ...timing, progress: t },
    }) };
  }, [deck, cue, owner, index, link]);
  const frame = progress < 1 ? pose.sample(progress) : undefined;
  const waiting = frame && cue.delay > 0 && progress === 0;
  return <div className="relative size-full overflow-hidden" data-stage={owner} data-index={index}>
    <svg className="size-full" viewBox={`${x} ${y} ${width} ${height}`} pointerEvents="none">
      <Scene ghost zoom={1} items={waiting ? frame.motion.before : frame?.sample ?? pose.after}
        transition={waiting ? undefined : frame?.motion} />
    </svg>
  </div>;
}
