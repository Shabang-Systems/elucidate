import { useNavigate } from "react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { tutorialCommand } from "../../api/tool-menu";
import { STRINGS } from "../../assets/strings.js";
import { SHORTCUTS, shortcutLabel } from "../../shotcuts.js";
import { control } from "../../player/transport";
import { Closing } from "./closing";
import { Practice } from "./practice";
import { MotionTiming } from "./motion-timing";
import { Gesture } from "./gesture";
import { Controls, promptIcons } from "./controls";
import { Slide, origin, destination } from "./slide";
import { CircleTemplates } from "./templates";
import { defaultCircle } from "../../api/style";
import { addSteps, journey, steps } from "./steps";

const labels = STRINGS.tutorial;
const lessonWidth = "w-[min(86vw,85dvh,560px)] max-[909px]:w-[min(86vw,70dvh,560px)] [@media(max-height:620px)]:w-[min(86vw,66dvh)]";
const keys = SHORTCUTS.components.tutorial;

export default function Tutorial({ seen }: { seen: string }) {
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [shadows, setShadows] = useState(true);
  const [start, setStart] = useState(origin);
  const [diameter, setDiameter] = useState(60);
  const [placement, setPlacement] = useState({ x: 25, y: 25 });
  const [end, setEnd] = useState(destination);
  const [templates, setTemplates] = useState(false);
  const [fill, setFill] = useState(defaultCircle.fill);
  const [duration, setDuration] = useState(.6);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [inspected, inspect] = useState<number>();
  const last = addSteps.filter(name => index > journey.indexOf(name)).length;
  const comparing = inspected !== undefined;
  const step = comparing ? "compare" : journey[index];
  const binding = step === "compare" ? "" : steps[step];
  const [prompt, suffix] = (templates ? labels.choose : labels[step]).split("{icon}");
  const animate = index >= journey.indexOf("frame") && index <= journey.indexOf("design");

  useLayoutEffect(() => {
    dialog.current?.focus();
  }, [step]);

  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    node.focus();
    try {
      localStorage.setItem(seen, "1");
    } catch {
      /* Private browsing can disable storage. */
    }
    return () => node.close();
  }, [seen]);

  const seek = (frame?: number) => {
    setPlaying(false);
    setProgress(0);
    inspect(frame !== undefined && frame < last ? frame : undefined);
  };
  const go = (to: number) => {
    if (to < 0 || to >= journey.length) {
      void navigate("..", { replace: true });
      return;
    }
    seek();
    setTemplates(false);
    if (to === 0) {
      setDuration(.6);
      setShadows(true);
      setFill(defaultCircle.fill);
      setStart(origin);
      setDiameter(60);
      setPlacement({ x: 25, y: 25 });
      setEnd(destination);
    }
    if (journey[to] === "motion") setShadows(true);
    if (journey[to] === "move" && to > index) setEnd(start);
    if (step === "move" && to > index) {
      const point = Math.hypot(end.x - start.x, end.y - start.y) < 5 ? (start.x < 320 ? destination : origin) : end;
      setEnd(point);
    }
    setIndex(to);
  };
  const next = () => {
    if (comparing) seek();
    else if (step === "templates") setTemplates(true);
    else if (step === "play") setPlaying(!playing);
    else go(index + 1);
  };
  const fade = (complete: () => void) => {
    const node = dialog.current!.querySelector("[data-practice]") ?? dialog.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return complete();
    if (node.getAnimations().length) return;
    node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: "ease-out", fill: "forwards" }).onfinish = complete;
  };
  const back = () => comparing ? seek() : go(index - 1);
  useEffect(() => {
    if (!playing) return;
    const milliseconds = Math.max(1, duration * 1000);
    const begin = performance.now() - progress * milliseconds;
    const tick = (now: number) => {
      const t = Math.max(0, (now - begin) / milliseconds);
      if (t >= 1) go(index + 1);
      else {
        setProgress(t);
        frame = requestAnimationFrame(tick);
      }
    };
    let frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, index, duration]);

  useEffect(() => {
    const command = (event: Event) => {
      const action = (event as CustomEvent).detail;
      if (!action) go(0);
      else if (action === step || (action === "animation" && step === "design")) next();
    };
    const key = (event: KeyboardEvent) => {
      if (templates || event.target instanceof HTMLInputElement) return;
      if (step === "practice" || step === "finish") return;
      event.stopImmediatePropagation();
      const name = event.key.toLowerCase();
      const chord =
        (event.metaKey || event.ctrlKey ? "mod+" : "") +
        (event.shiftKey ? "shift+" : "") +
        (name === " " ? "space" : name);
      if (name === "tab" && chord !== binding) return;
      if (event.target instanceof HTMLButtonElement && (chord === keys.accept || chord === "space") && !event.repeat)
        return;
      if (event.isComposing || event.altKey) return;
      if (chord !== binding && !Object.values<string>(keys).includes(chord)) return;
      event.preventDefault();
      if (event.repeat) return;
      if (chord === keys.close) go(-1);
      else if (chord === keys.previous && index) back();
      else if (chord === keys.next || chord === keys.accept || chord === binding) next();
    };
    window.addEventListener(tutorialCommand, command);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener(tutorialCommand, command);
      window.removeEventListener("keydown", key, true);
    };
  });

  return (
    <dialog
      ref={dialog}
      data-tutorial=""
      data-animation={animate}
      aria-label={labels.title}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none select-none bg-canvas text-ink outline-none backdrop:bg-transparent open:grid open:grid-rows-[auto_1fr_auto]"
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        go(-1);
      }}
    >
      {step === "finish" ? <Closing dismiss={() => fade(() => go(-1))} />
        : step === "practice" ? <Practice start={start} end={end} diameter={diameter} fill={fill}
          duration={duration} finish={() => fade(next)} back={back} />
        : <>
        <div data-tauri-drag-region className="h-16 [@media(max-height:620px)]:h-10" />
        <section className={`m-auto py-3 [@media(max-height:620px)]:py-0 ${lessonWidth}`}>
          {!index ? (
            <button
              className="absolute left-1/2 top-1/2 flex -translate-1/2 cursor-pointer items-center gap-3 text-[2rem] font-semibold tracking-tight"
              aria-label={labels.start}
              onClick={next}
            >
              <span aria-hidden className="size-4 bg-ocean motion-safe:animate-[square-in_550ms_ease-out_both]" />
              <span className="motion-safe:animate-[word-in_500ms_280ms_ease-out_both]">{STRINGS.files.name}</span>
            </button>
          ) : (
            <>
              <div className="relative left-1/2 mb-5 flex min-w-[min(86vw,360px)] -translate-x-1/2 items-center justify-between gap-3 [@media(max-height:620px)]:mb-2">
                <h1
                  aria-live="polite"
                  className="text-2xl [@media(max-height:620px)]:text-lg font-semibold tracking-tight"
                >
                  {prompt.split("*").map((text, i) => i % 2 ? <em key={i}>{text}</em> : text)}
                  {suffix && <><span aria-hidden className="inline-flex align-middle text-tray-icon">{promptIcons[step]}</span>{suffix}</>}
                </h1>
                {binding && step !== "templates" && (
                  <span className="flex shrink-0 items-center gap-2 text-sm text-control-muted">
                    {labels.shortcut}
                    <kbd className="rounded-md border border-tray-edge bg-tray px-2 py-1 font-sans text-xs font-medium text-control-muted">
                      {shortcutLabel(binding).replace("ARROWRIGHT", "→").replace("RIGHT", "→")}
                    </kbd>
                  </span>
                )}
              </div>
              <Slide
                frame={inspected ?? last}
                shadows={shadows}
                fill={fill}
                placement={placement}
                diameter={diameter}
                place={(point, size) => {
                  if (step === "place") setPlacement(point);
                  else {
                    setStart({ x: point.x / 3, y: point.y / 3 });
                    setDiameter(size / 3);
                  }
                  next();
                }}
                step={step}
                start={start}
                end={end}
                update={setEnd}
                progress={progress}
                playing={playing}
                next={next}
              />
              <div className="mt-5 flex h-[82px] items-start justify-center gap-4 [@media(max-height:620px)]:mt-2 max-[909px]:h-[142px] max-[909px]:flex-col max-[909px]:items-center max-[909px]:justify-start max-[909px]:gap-2.5 [&>*]:shrink-0">
                <Controls
                  animation={animate}
                  seek={seek}
                  last={last}
                  inspected={inspected}
                  shadows={shadows}
                  toggleShadows={() => setShadows(value => !value)}
                  progress={progress}
                  key={step}
                  step={step}
                  playing={playing}
                  next={next}
                />
              </div>
            </>
          )}
        </section>
        {step === "duration" && <MotionTiming duration={duration} commit={seconds => {
          setDuration(seconds);
          next();
        }} />}
        {!templates && !playing && step !== "start" && <Gesture key={step} step={step} />}
        {templates && <CircleTemplates fill={fill} dismiss={color => {
          setTemplates(false);
          if (color) {
            setFill(color);
            go(index + 1);
          }
        }} />}
        <footer className={`grid grid-cols-[minmax(76px,1fr)_minmax(0,560px)_minmax(76px,1fr)] items-center py-5 [@media(max-height:620px)]:py-1 ${!index ? "motion-safe:animate-[controls-in_360ms_1450ms_ease-out_both]" : ""}`}>
          <div className={`col-start-2 flex max-w-full items-center justify-self-center gap-3 ${lessonWidth}`}>
            <button className={control} disabled={!index} aria-label={STRINGS.player.previous} onClick={back}>
              <ArrowLeft />
            </button>
            <div className="h-0.5 grow bg-tray-edge/60">
              <div
                className="h-full bg-tool-active motion-safe:transition-all"
                style={{ width: ((index + 1) / journey.length) * 100 + "%" }}
              />
            </div>
            <button
              className={`flex h-8 cursor-pointer items-center gap-2 rounded-lg bg-tool-active px-3 text-sm font-medium text-tool-selected hover:brightness-95 disabled:opacity-60 [&>svg]:size-4 ${!index ? "motion-safe:animate-[start-pulse_1900ms_1850ms_ease-in-out_infinite]" : ""}`}
              disabled={playing}
              onClick={next}
            >
              {!index ? labels.begin : STRINGS.player.next}
              <ArrowRight />
            </button>
          </div>
          <button
            className="mr-3 cursor-pointer justify-self-end rounded-md px-3 py-1.5 text-sm font-medium text-control-muted/75 hover:bg-tool-hover hover:text-control-muted"
            onClick={() => go(-1)}
          >
            {labels.skip}
          </button>
        </footer>
      </>}
    </dialog>
  );
}
