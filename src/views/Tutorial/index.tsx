import { armOrigin, constrainArm } from "./arm";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { polar } from "../../api/cels/widgets";
import { tutorialCommand } from "../../api/tool-menu";
import { STRINGS } from "../../assets/strings.js";
import { SHORTCUTS, shortcutLabel } from "../../shotcuts.js";
import { control } from "../../player/transport";
import { Controls } from "./controls";
import { Slide, origin, destination } from "./slide";
import { journey, steps } from "./steps";

const seen = "elucidate.tutorial.v1";
const labels = STRINGS.tutorial;
const lessonWidth = "w-[min(86vw,85dvh,560px)] max-[909px]:w-[min(86vw,70dvh,560px)] [@media(max-height:620px)]:w-[min(86vw,66dvh)]";
const keys = SHORTCUTS.components.tutorial;

export function Tutorial() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(() => {
    try {
      return localStorage.getItem(seen) ? -1 : 0;
    } catch {
      return 0;
    }
  });
  const [start, setStart] = useState(origin);
  const [diameter, setDiameter] = useState(60);
  const [placement, setPlacement] = useState({ x: 25, y: 25 });
  const [end, setEnd] = useState(destination);
  const [hub, setHub] = useState(armOrigin(destination));
  const { distance, angle } = polar(hub, end);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [comparing, setComparing] = useState(false);
  const step = comparing ? "compare" : journey[index];
  const binding = step === "compare" ? "" : steps[step];
  const animate = index >= journey.indexOf("frame") && index < journey.indexOf("present");
  const open = index >= 0;

  useLayoutEffect(() => {
    dialog.current?.focus();
  }, [step]);

  useLayoutEffect(() => {
    if (!open) return;
    const node = dialog.current!;
    node.showModal();
    node.focus();
    try {
      localStorage.setItem(seen, "1");
    } catch {
      /* Private browsing can disable storage. */
    }
    return () => node.close();
  }, [open]);

  const seek = (frame: number) => {
    setPlaying(false);
    setProgress(0);
    setComparing(frame === 0);
  };
  const go = (to: number) => {
    seek(1);
    if (to === 0) {
      setStart(origin);
      setDiameter(60);
      setPlacement({ x: 25, y: 25 });
      setEnd(destination);
      setHub(armOrigin(destination));
    }
    if (journey[to] === "move" && to > index) setEnd(start);
    if (step === "move" && to > index) {
      const point = Math.hypot(end.x - start.x, end.y - start.y) < 5 ? (start.x < 320 ? destination : origin) : end;
      setEnd(point);
      setHub(armOrigin(point));
    }
    setIndex(to >= journey.length ? -1 : to);
  };
  const next = () => {
    if (comparing) seek(1);
    else if (step === "play" || step === "advance") setPlaying(!playing);
    else go(index + 1);
  };
  const back = () => comparing ? seek(1) : go(index - 1);
  useEffect(() => {
    if (!playing) return;
    const begin = performance.now() - progress * 600;
    const tick = (now: number) => {
      const t = Math.max(0, (now - begin) / 600);
      if (t >= 1) go(index + 1);
      else {
        setProgress(t);
        frame = requestAnimationFrame(tick);
      }
    };
    let frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, index]);

  useEffect(() => {
    const command = (event: Event) => {
      const action = (event as CustomEvent).detail;
      if (!action) go(0);
      else if (action === step || (action === "animation" && step === "design")) next();
    };
    const key = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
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
      if (step === "advance" && SHORTCUTS.views.player.next.some((key) => key === name)) {
        event.preventDefault();
        if (!event.repeat && !playing) next();
        return;
      }
      if (chord !== binding && !Object.values<string>(keys).includes(chord)) return;
      event.preventDefault();
      if (event.repeat) return;
      if (chord === keys.close) go(-1);
      else if (chord === keys.previous && index) back();
      else if (chord === keys.next || chord === keys.accept || chord === binding) next();
    };
    window.addEventListener(tutorialCommand, command);
    if (open) window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener(tutorialCommand, command);
      window.removeEventListener("keydown", key, true);
    };
  });

  if (!open) return null;
  return (
    <dialog
      ref={dialog}
      data-tutorial=""
      data-animation={animate}
      aria-label={labels.title}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none select-none bg-canvas text-ink outline-none open:grid open:grid-rows-[auto_1fr_auto]"
      onCancel={(e) => {
        e.preventDefault();
        go(-1);
      }}
    >
      <div data-tauri-drag-region className="flex justify-end px-6 py-4 [@media(max-height:620px)]:py-1">
        <button
          className="cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium text-control-muted hover:bg-tool-hover"
          onClick={() => go(-1)}
        >
          {labels.skip}
        </button>
      </div>
      <section className={`m-auto py-3 [@media(max-height:620px)]:py-0 ${lessonWidth}`}>
        {!index ? (
          <button
            className="mx-auto flex cursor-pointer items-center gap-3 text-[2rem] font-semibold tracking-tight"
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
                {labels[step]}
              </h1>
              {binding && (
                <span className="flex shrink-0 items-center gap-2 text-sm text-control-muted">
                  {labels.shortcut}
                  <kbd className="rounded-md border border-tray-edge bg-tray px-2 py-1 font-sans text-xs font-medium text-control-muted">
                    {shortcutLabel(binding).replace("ARROWRIGHT", "→").replace("RIGHT", "→")}
                  </kbd>
                </span>
              )}
            </div>
            <Slide
              hub={hub}
              distance={distance}
              placement={placement}
              diameter={diameter}
              place={(point, size) => {
                if (step === "place") setPlacement({ x: point.x / 38.4, y: point.y / 21.6 });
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
                visit={step => go(journey.indexOf(step))}
                shadows={["frame", "move", "shadows"].includes(journey[index])}
                progress={progress}
                angle={angle}
                hub={hub}
                distance={distance}
                resize={(value) => {
                  const length = Math.max(50, Math.min(180, value));
                  setEnd(constrainArm(hub, end, length));
                }}
                key={step}
                step={step}
                playing={playing}
                next={next}
                back={back}
              />
            </div>
          </>
        )}
      </section>
      <footer className={`mx-auto flex items-center gap-3 py-5 [@media(max-height:620px)]:py-1 ${lessonWidth}`}>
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
          className="flex h-8 cursor-pointer items-center gap-2 rounded-lg bg-tool-active px-3 text-sm font-medium text-tool-selected hover:brightness-95 disabled:opacity-60 [&>svg]:size-4"
          disabled={playing}
          onClick={next}
        >
          {!index ? labels.begin : step === "html" ? labels.finish : STRINGS.player.next}
          {step === "html" ? <Check /> : <ArrowRight />}
        </button>
      </footer>
    </dialog>
  );
}
