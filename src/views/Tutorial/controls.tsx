import { useId } from "react";
import { Tooltip } from "react-tooltip";
import { ArrowLeft, ArrowRight, Maximize, Pause, Play, Plus, Share, SkipBack, X } from "lucide-react";
import { designTools } from "../Editor";
import { animationTools } from "../../components/cels/desk";
import { SHORTCUTS } from "../../shotcuts.js";
import type { Point } from "../../api/scene";
import { ToolStrip } from "../../components/bottom";
import { frameButton, ShadowsIcon, timelineButton } from "../../components/cels/timeline";
import { control, ExportChoices } from "../../player/preview";
import { STRINGS } from "../../assets/strings.js";
import { NumericProperty, PropertyLock } from "../../components/cels/property";
import type { Step } from "./steps";

export function Controls({
  step,
  playing,
  next,
  back,
  distance,
  angle,
  hub,
  progress,
  resize,
}: {
  distance: number;
  angle: number;
  hub: Point;
  progress: number;
  resize: (value: number) => void;
  step: Step;
  playing: boolean;
  next: () => void;
  back: () => void;
}) {
  const tip = useId();
  const animation = ["measure", "span", "design"].includes(step);
  if (animation || ["slide", "place", "circle", "draw", "animation", "present"].includes(step)) {
    const label = animation ? STRINGS.animation.tools : STRINGS.editor.tools;
    const toggle = () => {
      if (step === "animation" || step === "design") next();
    };
    return (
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
            active={step === "span" ? "measure" : "select"}
            onSelect={(id) => {
              if (step === "measure" && id === "measure") next();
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
  }
  if (step === "midpoint" || step === "anchor") return null;
  if (["lockX", "lockY", "lock", "orbit"].includes(step)) {
    const measure = step === "lock" || step === "orbit";
    const values = measure ? { distance: 3 * distance, angle } : { x: 3 * hub.x, y: 3 * hub.y };
    const target = measure ? "distance" : step === "lockX" ? "x" : "y";
    return (
      <div className="grid w-56 gap-2 rounded-lg border border-tray-edge bg-tray p-2 text-xs shadow-tray">
        {Object.entries(values).map(([path, value]) => (
          <div key={path} className="flex min-w-0 items-center gap-1">
            <div inert={target !== path} className="rounded" data-guide={target === path && step !== "orbit" ? "action" : undefined}>
              <PropertyLock path={path} locked={(path === "x" && step === "lockY") || (path === "distance" && step === "orbit")}
                toggle={step === "orbit" ? back : next} />
            </div>
            <div inert={path !== "distance"} className="min-w-0 flex-1">
              <NumericProperty path={path} value={value} update={(n) => resize(n / 3)} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (step === "html" || step === "share" || step === "advance") {
    const s = STRINGS.player;
    const advance = step === "advance";
    return (
      <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center text-xs font-medium">
        <div className="col-start-2 flex items-center gap-1">
          <button className={control} title={s.restart} disabled={advance} onClick={back}>
            <SkipBack />
          </button>
          <button className={control} title={s.previous} disabled={advance} onClick={back}>
            <ArrowLeft />
          </button>
          <span className="px-2 tabular-nums">1<span className="mx-[0.25em]">/</span>1</span>
          <button className={control} title={s.next} disabled={!advance || playing} onClick={next}>
            <ArrowRight />
          </button>
          <button className={control} title={s.fullscreen} disabled>
            <Maximize />
          </button>
        </div>
        <div className="relative flex justify-end gap-1">
          {step === "html" && (
            <div className="absolute bottom-full right-9 mb-1 w-32 rounded-xl border border-tray-edge bg-tray p-1 text-tray-icon shadow-tray">
              <ExportChoices onSelect={(format) => (format === "html" ? next() : back())} />
            </div>
          )}
          <button
            data-guide={step === "share" ? "action" : undefined}
            title={s.export}
            className={control}
            aria-label={s.export}
            disabled={advance}
            onClick={step === "share" ? next : back}
          >
            <Share />
          </button>
          <button className={control} title={s.exit} disabled>
            <X />
          </button>
        </div>
      </div>
    );
  }
  const first = step === "frame";
  const shadows = step !== "play";
  return (
    <div className="flex h-[50px] items-center gap-0.5 rounded-xl border border-tray-edge bg-tray p-1 text-xs text-ink shadow-tray">
      <button
        className={timelineButton}
        disabled={shadows}
        data-guide={!shadows ? "action" : undefined}
        data-tooltip-id={tip}
        data-tooltip-content={playing ? STRINGS.animation.pause : STRINGS.animation.play}
        aria-label={playing ? STRINGS.animation.pause : STRINGS.animation.play}
        onClick={next}
      >
        {playing ? <Pause size={15} /> : <Play size={15} />}
      </button>
      <div className="flex items-center px-1">
        <span className={frameButton} aria-current={first ? "step" : undefined}>
          0
        </span>
        {!first && (
          <>
            <span className="relative grid w-8 place-items-center border-t-2 border-tray-edge">
              {playing || progress > 0 ? (
                <span className="absolute h-5 w-0.5 bg-tool-active" style={{ left: progress * 100 + "%" }} />
              ) : (
                <span className="absolute size-1.5 rounded-full border border-tool-active/60 bg-tray" />
              )}
            </span>
            <span className={frameButton} aria-current={playing || progress > 0 ? undefined : "step"}>
              1<span className="absolute -top-[7px] size-1 rounded-full bg-tool-active" />
            </span>
          </>
        )}
      </div>
      <button
        className={timelineButton}
        data-tooltip-id={tip}
        data-tooltip-content={STRINGS.animation.next}
        data-guide={first ? "action" : undefined}
        disabled={!first}
        onClick={next}
        aria-label={STRINGS.animation.next}
      >
        <Plus size={16} />
      </button>
      <button
        className={timelineButton}
        data-tooltip-id={tip}
        data-tooltip-content={STRINGS.animation.ghosts}
        data-guide={step === "shadows" ? "action" : undefined}
        disabled={first || step === "move"}
        aria-pressed={shadows}
        onClick={shadows ? next : back}
        aria-label={STRINGS.animation.ghosts}
      >
        <ShadowsIcon />
      </button>
      <Tooltip id={tip} delayShow={300} />
    </div>
  );
}
