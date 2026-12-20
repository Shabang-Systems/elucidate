import { useEffect, useState } from "react";
import { Play, Pause } from "lucide-react";
import { STRINGS } from "../src/assets/strings.js";
import { FrameButton, ShadowsIcon, timelineButton } from "../src/components/cels/timeline-buttons";
import { EdgeStroke } from "../src/components/cels/edge-stroke";
import { eased } from "../src/api/cels/timing";
import { Draggable, type Point } from "./drag";

const labels = STRINGS.animation;
export const poses = [{ x: 114, y: 397 }, { x: 447, y: 126 }, { x: 826, y: 344 }];

export function Motion({ points, change }: { points: Point[]; change?: (next: Point[]) => void }) {
  const [shadows, toggle] = useState(true);
  const [frame, seek] = useState(change ? 2 : 0);
  const [playing, play] = useState(!change);
  useEffect(() => {
    if (!playing) return;
    const start = performance.now() - frame * 850;
    let id: number;
    const tick = (now: number) => {
      const time = Math.max(0, (now - start) / 850);
      seek(Math.min(2, matchMedia("(prefers-reduced-motion: reduce)").matches ? Math.floor(time) : time));
      if (time < 2) id = requestAnimationFrame(tick);
      else play(false);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing]);

  const i = Math.min(Math.floor(frame), 1);
  const t = eased({ ease: "ease" }, frame - i);
  const from = points[i], to = points[i + 1];
  const position = {
    x: from.x + t * (to.x - from.x),
    y: from.y + t * (to.y - from.y) - 4 * t * (1-t) * (Math.min(from.y, to.y) - 80),
  };
  const guides = change && shadows && !playing && Number.isInteger(frame);
  const title = playing ? labels.pause : labels.play;
  return <>
    <svg className="slide text-crimson" viewBox="0 0 960 540" aria-label={STRINGS.website.path}>
      {guides && points.slice(0, frame).map((p, index) => {
        const end = points[index + 1];
        const path = `M${p.x} ${p.y} Q${(p.x+end.x)/2} ${(p.y+end.y)/2 - 2*(Math.min(p.y,end.y)-80)} ${end.x} ${end.y}`;
        return <g key={index}>
          <circle cx={p.x} cy={p.y} r="77" fill="#64748b" opacity={index === frame - 1 ? .2 : .04} />
          <EdgeStroke start={p} end={end} path={path} zoom={.6} motion="circle"/>
        </g>;
      })}
      <Draggable at={position} label={STRINGS.website.circle} move={playing ? undefined : change && (p => {
        const index = Math.round(frame);
        seek(index);
        change(points.map((v, j) => j === index ? {
          x: Math.min(880, Math.max(80, p.x)), y: Math.min(460, Math.max(80, p.y)),
        } : v));
      })}>
        <circle r="77" fill="#3e7cb1"/>
      </Draggable>
    </svg>
    {change && <div className="tools timeline text-xs">
      <button className={timelineButton} title={title} aria-label={title}
        onClick={() => { if (frame === 2) seek(0); play(!playing); }}>
        {playing ? <Pause size={15} /> : <Play size={15} />}
      </button>
      {points.map((_, index) => <div className="flex items-center" key={index}>
        {!!index && <span className="relative grid w-8 place-items-center border-t-2 border-tray-edge">
          <span className="absolute -top-1 size-1.5 rounded-full border border-crimson/60 bg-white" />
          {frame > index - 1 && frame < index && <span className="absolute h-5 w-0.5 bg-crimson" style={{left:(frame-index+1)*100+"%"}} />}
        </span>}
        <FrameButton index={index} current={frame === index} onClick={() => { play(false); seek(index); }} />
      </div>)}
      <button className={timelineButton} title={labels.ghosts} aria-label={labels.ghosts}
        aria-pressed={shadows} onClick={() => toggle(!shadows)}><ShadowsIcon /></button>
    </div>}
  </>;
}
