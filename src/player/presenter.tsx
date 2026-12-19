import { PresenterClock } from "./clock";
import { buildsLeft } from "./sequence";
import { TransitionStatus } from "./transition-status";
import { SlideList } from "./slide-list";
import { ArrowLeft, ArrowRight, GitBranch, MonitorOff, Pause, Play, RotateCcw, SkipBack, Square, X } from "lucide-react";
import { useEffect, useState } from "react";
import { STRINGS } from "../assets/strings.js";
import type { Scene } from "../api/scene";
import { RecordedStage } from "./frames/playback";
import { useShow, type Action, type Monitor } from "./use-show";
import { usePlayerKeys } from "./controls";
import type { Take } from "./frames/take";

const s = STRINGS.player;
export type PresenterLayout = "next" | "current" | "both";
type Controls = { clock?: PresenterClock; Stage?: typeof RecordedStage; showNotes?: boolean; recording?: boolean; layout?: PresenterLayout; progress?: number; send: (action: Action) => void; deck: Scene; monitor: Monitor };

function Timer({ clock: shared }: Pick<Controls, "clock">) {
  const [clock] = useState(() => shared ?? new PresenterClock());
  const [paused, pause] = useState(clock.paused);
  const [seconds, display] = useState(() => clock.seconds());
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => display(clock.seconds()), 200);
    return () => clearInterval(timer);
  }, [clock, paused]);
  return <div className="flex items-center gap-3">
    <time className="text-3xl font-medium tabular-nums">{[Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2,"0")).join(":")}</time>
    <button title={paused ? s.resume : s.pause} onClick={() => {
      clock.toggle();
      pause(clock.paused);
      display(clock.seconds());
    }}>{paused ? <Play/> : <Pause/>}</button>
    <button title={s.reset} onClick={() => { clock.reset(); display(0); }}><RotateCcw/></button>
  </div>;
}

export function RecordingPresenter({ deck, take, layout, showNotes, exit }: {
  deck: Scene; take: Take; showNotes: boolean; layout: PresenterLayout; exit: () => void;
}) {
  const show = useShow(deck, exit, {take});
  usePlayerKeys(show.send);
  return <Presenter {...show} deck={deck} recording showNotes={showNotes} layout={layout === "next" ? "both" : layout}/>;
}

export function Presenter({ clock, Stage = RecordedStage, send, deck, monitor, layout = "next", recording, progress, showNotes = true }: Controls) {
  const { current, next, black, options, canBack } = monitor;
  return <div className="flex h-dvh bg-canvas text-tray-icon">
    <SlideList Stage={Stage} deck={deck} current={current.owner} send={send}/>
    <main className="grid min-w-0 flex-1 grid-rows-[auto_minmax(0,1fr)_auto] gap-4 p-5 pt-10 select-none [&_button]:cursor-pointer [&_button]:rounded-md [&_button]:p-2 [&_button:hover]:bg-tool-hover [&_button:disabled]:opacity-30 [&_svg.lucide]:size-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <TransitionStatus running={monitor.running} remaining={buildsLeft(deck, current)}/>
          <Timer clock={clock}/>
        </div>
        <div className="flex items-center gap-2">
          <button title={s.restart} onClick={() => send("restart")}><SkipBack/></button>
          <button title={s.blackout} className="aria-pressed:text-ocean" aria-pressed={black} onClick={() => send("blackout")}><MonitorOff/></button>
          <button title={recording ? s.stopRecording : s.exit} onClick={() => send("exit")}>
            {recording ? <Square className="text-red-700" fill="currentColor"/> : <X/>}
          </button>
        </div>
      </div>
      <div className={layout === "both" ? "grid min-h-0 grid-cols-2 gap-4" : "grid min-h-0"}>
        {(["current","next"] as const).map(which => {
          if (layout !== "both" && layout !== which) return null;
          const cue = which === "current" ? current : next;
          const hidden = recording && black && which === "current";
          const name = cue && deck.slides[cue.owner].name;
          return <section key={which} className="grid min-h-0 min-w-0 grid-rows-[2rem_1fr] gap-2">
            <div className="flex items-center gap-3 text-sm font-medium">
              {cue ? s[which] : s.end}
              {name && name !== STRINGS.editor.slide && <span className="truncate text-control-muted">{name}</span>}
            </div>
            {cue && <div className={`relative min-h-0 overflow-hidden ${hidden ? "bg-black" : ""}`}>
              <div className={`absolute inset-0 ${hidden ? "invisible" : ""}`}>
                <Stage deck={deck} cue={cue} progress={which === "current" ? progress : 1}/>
              </div>
            </div>}
          </section>;
        })}
      </div>
      {showNotes && deck.slides[current.owner].notes?.trim() && <p key={current.owner} className="max-h-[24dvh] select-text overflow-auto rounded-lg border border-tray-edge bg-tray p-3 whitespace-pre-wrap wrap-anywhere text-base leading-relaxed">{deck.slides[current.owner].notes}</p>}
      <div className="flex items-center justify-between">
        <span className="text-sm tabular-nums">{deck.order.indexOf(current.owner)+1} / {deck.order.length}</span>
        <div className="flex gap-3">
          {options.length > 1 && <button title={s.branch} disabled={monitor.running} onClick={() => send("branch")}><GitBranch/></button>}
          <button title={s.previous} disabled={!canBack} onClick={() => send("previous")}><ArrowLeft/></button>
          <button title={s.next} disabled={!next && !monitor.running} onClick={() => send("next")}><ArrowRight/></button>
        </div>
      </div>
    </main>
  </div>;
}
