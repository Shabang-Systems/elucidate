import { useState } from "react";
import { STRINGS } from "../src/assets/strings.js";
import { ShadowsIcon, timelineButton } from "../src/components/cels/timeline-buttons";
import { EdgeStroke } from "../src/components/cels/edge-stroke";
import { Draggable, type Point } from "./drag";
import { Cursor, useExample } from "./example";
import { Timeline, useTimeline } from "./timeline";

export const poses = [{ x: 112, y: 408 }, { x: 440, y: 136 }, { x: 836, y: 382 }];

export function Motion({ points, change }: { points: Point[]; change?: (next: Point[]) => void }) {
  const { ref, amount, cursor } = useExample(!!change);
  const [shadows, toggle] = useState(true);
  const [edited, edit] = useState(false);
  const track = useTimeline(!change);
  const { frame, i, t, playing, seek } = track;
  const path = change && !edited
    ? [points[0], points[1], { x: 836 - amount * 105, y: 382 - amount * 235 }] : points;
  const from = path[i], to = path[i + 1];
  const position = {
    x: from.x + t * (to.x - from.x),
    y: from.y + t * (to.y - from.y) - 4 * t * (1-t) * (Math.min(from.y, to.y) - 80),
  };
  const guides = change && shadows && !playing && Number.isInteger(frame);
  return <div ref={ref} className="motion">
    <div className="relative">
      <svg viewBox="0 0 960 540" aria-label={STRINGS.website.path}>
        {guides && path.slice(0, frame).map((p, index) => {
          const end = path[index + 1];
          const line = `M${p.x} ${p.y} Q${(p.x+end.x)/2} ${(p.y+end.y)/2 - 2*(Math.min(p.y,end.y)-80)} ${end.x} ${end.y}`;
          return <g key={index}>
            <circle cx={p.x} cy={p.y} r="86" fill="#64748b" opacity={index === frame - 1 ? .2 : .04} />
            <EdgeStroke start={p} end={end} path={line} zoom={.6} motion="circle"/>
          </g>;
        })}
        <Draggable at={position} label={STRINGS.website.circle} move={playing ? undefined : change && (p => {
          const index = Math.round(frame);
          seek(index);
          edit(true);
          change(path.map((v, j) => j === index ? {
            x: Math.min(872, Math.max(88, p.x)), y: Math.min(452, Math.max(88, p.y)),
          } : v));
        })}>
          <circle r="86" fill="#b9314f"/>
        </Draggable>
      </svg>
      {change && <Cursor time={cursor} x={(position.x + 10)/9.6} y={(position.y + 12)/5.4}/>}
    </div>
    {change && <div className="tray timeline">
      <Timeline track={track} />
      <button className={timelineButton} title={STRINGS.animation.ghosts} aria-label={STRINGS.animation.ghosts}
        aria-pressed={shadows} onClick={() => toggle(!shadows)}><ShadowsIcon /></button>
    </div>}
  </div>;
}
