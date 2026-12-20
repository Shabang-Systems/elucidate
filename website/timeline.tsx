import { useEffect, useState } from "react";
import { Play, Pause } from "lucide-react";
import { STRINGS } from "../src/assets/strings.js";
import { FrameButton, timelineButton } from "../src/components/cels/timeline-buttons";
import { eased } from "../src/api/cels/timing";

export function useTimeline(auto = false) {
  const [frame, seek] = useState(auto ? 0 : 2);
  const [playing, play] = useState(auto);
  useEffect(() => {
    if (!playing) return;
    const start = performance.now() - frame * 950;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let id: number;
    const tick = (now: number) => {
      const t = Math.max(0, (now - start) / 950);
      seek(Math.min(2, reduced ? Math.floor(t) : t));
      if (t < 2) id = requestAnimationFrame(tick);
      else play(false);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing]);
  const i = Math.min(Math.floor(frame), 1);
  return { frame, i, t: eased({ ease: "ease" }, frame - i), playing, seek, play };
}

export function Timeline({ track }: { track: ReturnType<typeof useTimeline> }) {
  const { frame, playing, play, seek } = track;
  const title = playing ? STRINGS.animation.pause : STRINGS.animation.play;
  return <>
    <button className={timelineButton} title={title} aria-label={title}
      onClick={() => { if (frame === 2) seek(0); play(!playing); }}>
      {playing ? <Pause size={15} /> : <Play size={15} />}
    </button>
    {[0,1,2].map(index => <div className="flex items-center" key={index}>
      {!!index && <span className="relative grid w-8 place-items-center border-t-2 border-tray-edge">
        <span className="absolute -top-1 size-1.5 rounded-full border border-crimson/60 bg-white" />
        {frame > index - 1 && frame < index && <span className="absolute h-5 w-0.5 bg-crimson" style={{left:(frame-index+1)*100+"%"}} />}
      </span>}
      <FrameButton index={index} current={frame === index} onClick={() => { play(false); seek(index); }} />
    </div>)}
  </>;
}
