import { ArrowLeft, ArrowRight, GitBranch, MonitorOff, Pause, Play, RotateCcw, SkipBack, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { STRINGS } from "../assets/strings.js";
import type { Scene } from "../api/scene";
import { Stage } from "./stage";
import type { Action, Monitor } from "./use-show";

const s = STRINGS.player;
type Controls = { send: (action: Action) => void; deck: Scene; monitor: Monitor };

function Timer() {
  const [paused, pause] = useState(false);
  const [seconds, display] = useState(0);
  const elapsed = useRef(0);
  useEffect(() => {
    if (paused) return;
    let last = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      elapsed.current += now - last;
      last = now;
      display(Math.floor(elapsed.current / 1000));
    }, 200);
    return () => clearInterval(timer);
  }, [paused]);
  return <div className="flex items-center gap-3">
    <time className="text-3xl font-medium tabular-nums">{[Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2,"0")).join(":")}</time>
    <button title={paused ? s.resume : s.pause} onClick={() => pause(!paused)}>{paused ? <Play/> : <Pause/>}</button>
    <button title={s.reset} onClick={() => { elapsed.current = 0; display(0); }}><RotateCcw/></button>
  </div>;
}

export function Presenter({ send, deck, monitor }: Controls) {
  const { current, next, black, options, canBack } = monitor;
  return <main className="grid h-dvh grid-rows-[auto_1fr_auto] gap-4 bg-canvas p-5 pt-10 text-tray-icon select-none [&_button]:cursor-pointer [&_button]:rounded-md [&_button]:p-2 [&_button:hover]:bg-tool-hover [&_button:disabled]:opacity-30 [&_svg.lucide]:size-5">
    <div className="flex items-center justify-between"><Timer/>
      <div className="flex items-center gap-2">
        <button title={s.restart} onClick={() => send("restart")}><SkipBack/></button>
        <button title={s.blackout} className="aria-pressed:text-ocean" aria-pressed={black} onClick={() => send("blackout")}><MonitorOff/></button>
        <button title={s.exit} onClick={() => send("exit")}><X/></button>
      </div>
    </div>
    <div className="grid min-h-0 grid-rows-[auto_1fr] gap-2">
      <div className="flex items-center gap-1 text-sm font-medium">
        {s.next} · {next ? deck.slides[next.owner].name || STRINGS.editor.slide : s.end}
        {options.length > 1 && <button title={s.branch} onClick={() => send("branch")}><GitBranch/></button>}
      </div>
      <div className="min-h-0">{next && <Stage deck={deck} cue={next}/>}</div>
    </div>
    <div className="flex items-center justify-between">
      <span className="text-sm tabular-nums">{deck.order.indexOf(current.owner)+1} / {deck.order.length} · {deck.slides[current.owner].name || STRINGS.editor.slide}</span>
      <div className="flex gap-3">
        <button title={s.previous} disabled={!canBack} onClick={() => send("previous")}><ArrowLeft/></button>
        <button title={s.next} disabled={!next} onClick={() => send("next")}><ArrowRight/></button>
      </div>
    </div>
  </main>;
}
