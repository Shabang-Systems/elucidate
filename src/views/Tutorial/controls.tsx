import { ArrowRight, Circle, Pause, Play, Plus, Presentation, Ruler, Share, SquarePlus } from "lucide-react";
import { buttonClass, ModeButtons, trayClass } from "../../components/bottom";
import { frameButton, ShadowsIcon, timelineButton } from "../../components/cels/timeline";
import { control, ExportChoices } from "../../player/preview";
import { STRINGS } from "../../assets/strings.js";
import { NumericProperty, PropertyLock } from "../../components/cels/property";
import type { Step } from "./steps";

const tools = {
  slide: SquarePlus,
  place: SquarePlus,
  circle: Circle,
  draw: Circle,
  measure: Ruler,
  span: Ruler,
  present: Presentation,
};

export function Controls({
  step,
  playing,
  next,
  back,
  distance,
  resize,
}: {
  distance: number;
  resize: (value: number) => void;
  step: Step;
  playing: boolean;
  next: () => void;
  back: () => void;
}) {
  const label = STRINGS.tutorial[step];
  if (step === "animation") return <ModeButtons toggle={next} />;
  if (step in tools) {
    const Icon = tools[step as keyof typeof tools];
    const selected = step === "place" || step === "draw" || step === "span";
    return (
      <div className={trayClass}>
        <button className={buttonClass} aria-label={label} aria-pressed={selected} onClick={selected ? back : next}>
          <Icon size={Icon === Ruler ? 18 : 20} />
          {(step === "circle" || step === "draw") && (
            <span
              aria-hidden
              className="absolute top-1 right-1 size-0 border-t-[5px] border-l-[5px] border-t-current border-l-transparent"
            />
          )}
        </button>
      </div>
    );
  }
  if (step === "midpoint") return null;
  if (step === "lock" || step === "orbit")
    return (
      <div className="w-56 rounded-lg border border-tray-edge bg-tray p-2 text-xs shadow-tray">
        <div className="flex min-w-0 items-center gap-1">
          <PropertyLock path="distance" locked={step === "orbit"} toggle={step === "lock" ? next : back} />
          <NumericProperty path="distance" value={distance} update={resize} />
        </div>
      </div>
    );
  if (step === "advance")
    return (
      <button className={control} aria-label={label} onClick={next}>
        <ArrowRight />
      </button>
    );
  if (step === "html" || step === "share")
    return (
      <div className="relative ml-auto">
        {step === "html" && (
          <div className="absolute bottom-full right-0 mb-1 w-32 rounded-xl border border-tray-edge bg-tray p-1 text-tray-icon shadow-tray">
            <ExportChoices onSelect={(format) => (format === "html" ? next() : back())} />
          </div>
        )}
        <button className={control} aria-label={STRINGS.player.export} onClick={step === "share" ? next : back}>
          <Share />
        </button>
      </div>
    );
  const first = step === "frame";
  const shadows = step === "play";
  return (
    <div className="flex h-[50px] items-center gap-0.5 rounded-xl border border-tray-edge bg-tray p-1 text-xs text-ink shadow-tray">
      <button
        className={timelineButton}
        disabled={!shadows}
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
              <span className="absolute size-1.5 rounded-full border border-tool-active/60 bg-tray" />
            </span>
            <span className={frameButton} aria-current="step">
              1<span className="absolute -top-[7px] size-1 rounded-full bg-tool-active" />
            </span>
          </>
        )}
      </div>
      <button className={timelineButton} disabled={!first} onClick={next} aria-label={STRINGS.animation.next}>
        <Plus size={16} />
      </button>
      <button
        className={timelineButton}
        disabled={!shadows && step !== "shadows"}
        aria-pressed={shadows}
        onClick={shadows ? back : next}
        aria-label={STRINGS.animation.ghosts}
      >
        <ShadowsIcon />
      </button>
    </div>
  );
}
