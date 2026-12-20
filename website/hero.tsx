import { useState, type ReactNode } from "react";
import { Desk } from "./desk";
import { useAppSelector } from "../src/api/store";
import { selectItems } from "../src/views/Editor/layout";
import Scene from "../src/components/scene";
import { STRINGS } from "../src/assets/strings.js";
import { Star } from "./design";
import { Pulley } from "./simulate";
import { Timeline, useTimeline } from "./timeline";
import { Headline } from "./headline";
import { useExample } from "./example";

export type Slide = { offsets: number[]; size: number };
export const firstSlide: Slide = { size: 1, offsets: [-66, 66, 62] };
export function Hero({ slide, change, present, actions }: {
  slide: Slide; actions?: ReactNode; change?: (slide: Slide) => void; present?: () => void;
}) {
  const [animate, mode] = useState(false);
  const { ref, amount, cursor } = useExample(!!change);
  const track = useTimeline(!change);
  const { frame, i, t, play, playing, seek } = track;
  const { offsets, size } = slide;
  const { tool, x, y, zoom } = useAppSelector(state => state.slides.viewport);
  const items = useAppSelector(selectItems);
  const toggle = () => {
    if (!animate) pull?.(offset);
    play(false);
    mode(!animate);
  };
  const offset = animate || !change ? offsets[i] + (offsets[i+1] - offsets[i]) * t
    : offsets[2] - (offsets === firstSlide.offsets ? 128 * amount : 0);
  const pull = change && ((next: number) => {
    const at = animate ? Math.round(frame) : 2;
    play(false);
    seek(at);
    change({ ...slide, offsets: offsets.map((value, index) => index === at ? next : value) });
  });
  return <div ref={ref} className="workspace" data-animation={animate}>
    <div className="canvas">
      <div className="paper" style={change ? { transform: `translate(${x}px,${y}px)` } : undefined}>
      <div className="headline">
        <div className="title"><Headline/>
        <Star angle={offset * .32} size={size} selected={!!change && !playing}
          resize={change && tool === "resize" ? size => change({ ...slide, size }) : undefined}/></div>
        <div className="wordmark"><span/>{STRINGS.files.name}</div>
        {actions}
      </div>
      <Pulley offset={offset} pull={tool === "pan" ? undefined : pull} cursor={change && !animate ? cursor : 0}/>
      </div>
    </div>
    {change ? <Desk animate={animate} toggle={toggle} present={present}>
      {animate && <div className="tray timeline"><Timeline track={track}/></div>}
    </Desk> : <svg className="pointer-events-none absolute inset-0 size-full">
      <g transform={`translate(${x} ${y}) scale(${zoom})`}><Scene items={items} ghost/></g>
    </svg>}
  </div>;
}
