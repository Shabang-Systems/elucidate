import { useId, type ReactNode } from "react";
import { Tooltip } from "react-tooltip";
import { Pause, Play, Plus, Square } from "lucide-react";
import { designTools } from "../../components/design-tools";
import { animationTools } from "../../components/cels/desk";
import { SHORTCUTS } from "../../shotcuts.js";
import { modeIcons, ToolStrip } from "../../components/bottom";
import { FrameButton, ShadowsIcon, timelineButton } from "../../components/cels/timeline-buttons";
import { STRINGS } from "../../assets/strings.js";
import { addSteps, type Step } from "./steps";

const plus = <Plus size={16} />;
export const promptIcons: Partial<Record<Step, ReactNode>> = {
  ...modeIcons,
  frame: plus, hideFrame: plus, showFrame: plus,
  play: <Play size={15} />,
  startHere: <Play size={13} fill="currentColor" className="text-slide-focus" />,
  stopHere: <Square size={13} fill="currentColor" className="text-slide-focus" />,
};
for (const tool of [...designTools, ...animationTools]) {
  for (const choice of "options" in tool ? tool.options : [tool]) {
    if (choice.id === "slide" || choice.id === "circle" || choice.id === "visibility")
      promptIcons[choice.id] = choice.icon;
  }
}

export function Controls({
  step,
  animation,
  playing,
  seek,
  last,
  inspected,
  shadows,
  toggleShadows,
  next,
  progress,
}: {
  progress: number;
  step: Step;
  animation: boolean;
  playing: boolean;
  seek: (frame: number) => void;
  last: number;
  inspected?: number;
  shadows: boolean;
  toggleShadows: () => void;
  next: () => void;
}) {
  const tip = useId();
  const label = animation ? STRINGS.animation.tools : STRINGS.editor.tools;
  const toggle = () => {
    if (step === "animation" || step === "design") next();
  };
  const tools = (
    <div role="group" aria-label={label} className="flex w-max shrink-0 items-center gap-2 text-tray-icon">
      {animation ? (
        <ToolStrip
          guide={step}
          animation
          toggle={toggle}
          tools={animationTools}
          label={label}
          shortcuts={SHORTCUTS.components.animation}
          recent={["select"]}
          active={["hide", "showFrame", "show"].includes(step) ? "visibility" : "select"}
          onSelect={(id) => {
            if (id === step) next();
          }}
        />
      ) : (
        <ToolStrip
          guide={step}
          toggle={toggle}
          tools={designTools}
          label={label}
          shortcuts={SHORTCUTS.views.editor}
          recent={["select", "circle", "text", "pen", "html"]}
          active={step === "place" ? "slide" : step === "draw" ? "circle" : "select"}
          onSelect={(id) => {
            if (id === step) next();
          }}
          practice={
            step === "slide" || step === "place"
              ? undefined
              : () => {
                  if (step === "present") next();
                }
          }
        />
      )}
    </div>
  );
  if (!animation) return tools;
  const adding = step !== "compare" && addSteps.includes(step);
  const selected = playing || progress > 0 ? undefined : inspected ?? last;
  const play = step === "play";
  return <>
    {tools}
    <div className="flex h-[50px] items-center gap-0.5 rounded-xl border border-tray-edge bg-tray p-1 text-xs text-ink shadow-tray">
      <button
        className={timelineButton}
        disabled={!play}
        data-guide={play ? "action" : undefined}
        data-tooltip-id={tip}
        data-tooltip-content={playing ? STRINGS.animation.pause : STRINGS.animation.play}
        aria-label={playing ? STRINGS.animation.pause : STRINGS.animation.play}
        onClick={next}
      >
        {playing ? <Pause size={15} /> : promptIcons.play}
      </button>
      <div className="flex items-center px-1">
        {Array.from({ length: last + 1 }, (_, i) => (
          <div key={i} className="flex shrink-0 items-center">
            {i > 0 && (
              <span className="relative grid w-8 place-items-center border-t-2 border-tray-edge">
                {selected === undefined ? (
                  <span className="absolute h-5 w-0.5 bg-tool-active" style={{ left: progress * 100 + "%" }} />
                ) : (
                  <span className="absolute size-1.5 rounded-full border border-tool-active/60 bg-tray" />
                )}
              </span>
            )}
            <FrameButton index={i} current={selected === i}
              data-guide={step === "compare" && i === last ? "action" : undefined}
              onClick={() => { if (selected !== i) seek(i); }} />
          </div>
        ))}
      </div>
      <button
        className={timelineButton}
        data-tooltip-id={tip}
        data-tooltip-content={STRINGS.animation.next}
        data-guide={adding ? "action" : undefined}
        disabled={!adding}
        onClick={next}
        aria-label={STRINGS.animation.next}
      >
        {plus}
      </button>
      <button
        className={timelineButton}
        data-tooltip-id={tip}
        data-tooltip-content={STRINGS.animation.ghosts}
        disabled={!last || playing || step === "motion" || step === "duration"}
        aria-pressed={shadows}
        onClick={toggleShadows}
        aria-label={STRINGS.animation.ghosts}
      >
        <ShadowsIcon />
      </button>
      <Tooltip id={tip} delayShow={300} />
    </div>
  </>;
}
