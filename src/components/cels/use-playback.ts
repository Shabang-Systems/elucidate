import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { seek, setDesk } from "../../api/cels/studio";
import { intervalSteps, playbackDuration, slideDuration } from "../../api/cels/timing";
import { useCel } from "./use-cel";

// Use one clock per transition. Pausing retains its raw fraction, not eased time.
export function usePlayback() {
  const dispatch = useAppDispatch();
  const { data, link, frame, index, owner, transition, frames } = useCel();
  const { progress, playing, base } = useAppSelector(state => state.studio);
  const play = () => {
    if (!frames.length) return;
    if (playing) dispatch(setDesk({ playing: false }));
    else {
      const next = progress !== undefined ? index : index === frames.length ? 1 : index + 1;
      dispatch(seek({ owner, index: next, progress: progress ?? 0, playing: true }));
    }
  };
  useEffect(() => {
    if (!playing || !frame) return;
    const duration = link ? slideDuration(data.slideLinks![link], transition) * 1000 : Math.max(0, ...intervalSteps(base, { owner, index }).map(playbackDuration)) * 1000;
    const start = performance.now() + (progress ? -progress * duration : frame.delay * 1000);
    let request: number;
    const tick = (time: number) => {
      if (time < start + duration) {
        if (time >= start) dispatch(setDesk({ progress: (time - start) / duration }));
        request = requestAnimationFrame(tick);
      } else if (frames[index]?.automatic) {
        dispatch(seek({ owner, index: index + 1, progress: 0, playing: true }));
      } else dispatch(seek({ owner, index }));
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [dispatch, playing, owner, index, frame, frames, transition, link, data.slideLinks]);
  return play;
}
