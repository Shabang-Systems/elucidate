import { constrainArm } from "./arm";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { tutorialCommand } from "../../api/tool-menu";
import { STRINGS } from "../../assets/strings.js";
import { SHORTCUTS, shortcutLabel } from "../../shotcuts.js";
import { control } from "../../player/preview";
import { Controls } from "./controls";
import { Slide, origin, destination } from "./slide";
import { journey, steps } from "./steps";

const seen = "elucidate.tutorial.v1";
const labels = STRINGS.tutorial;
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
  const [end, setEnd] = useState(destination);
  const [arm, setArm] = useState({ x: 440, y: 180 });
  const [distance, setDistance] = useState(120);
  const [playing, setPlaying] = useState(false);
  const step = journey[index];
  const binding = steps[step];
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

  const go = (to: number) => {
    setPlaying(false);
    if (to === 0) {
      setStart(origin);
      setEnd(destination);
      setArm({ x: 440, y: 180 });
      setDistance(120);
    }
    if (journey[to] === "move" && to > index) setEnd(start);
    if (step === "move" && to > index && Math.hypot(end.x - start.x, end.y - start.y) < 5)
      setEnd(start.x < 320 ? destination : origin);
    setIndex(to >= journey.length ? -1 : to);
  };
  const next = () => {
    if (step === "play" || step === "advance") setPlaying(!playing);
    else go(index + 1);
  };
  const back = () => go(index - 1);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => go(index + 1), 850);
    return () => clearTimeout(timer);
  }, [playing, index]);

  useEffect(() => {
    const command = (event: Event) => {
      const action = (event as CustomEvent).detail;
      if (!action) go(0);
      else if (action === step) next();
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
      <div data-tauri-drag-region className="flex justify-end px-6 py-4 [@media(max-height:560px)]:py-1">
        <button
          className="cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium text-control-muted hover:bg-tool-hover"
          onClick={() => go(-1)}
        >
          {labels.skip}
        </button>
      </div>
      <section className="m-auto w-[min(86vw,85dvh,560px)] [@media(max-height:560px)]:w-[min(86vw,66dvh)] py-3">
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
            <div className="mb-5 [@media(max-height:560px)]:mb-2 flex items-center justify-between gap-3">
              <h1
                aria-live="polite"
                className="text-2xl [@media(max-height:560px)]:text-lg font-semibold tracking-tight"
              >
                {labels[step]}
              </h1>
              {binding && (
                <kbd className="rounded-md border border-tray-edge bg-tray px-2 py-1 font-sans text-xs font-medium text-control-muted">
                  {shortcutLabel(binding).replace("ARROWRIGHT", "→").replace("RIGHT", "→")}
                </kbd>
              )}
            </div>
            <Slide
              distance={distance}
              step={step}
              start={start}
              end={["measure", "span", "midpoint", "lock", "orbit"].includes(step) ? arm : end}
              update={step === "draw" ? setStart : step === "orbit" ? setArm : setEnd}
              playing={playing}
              next={next}
            />
            <div className="mt-5 [@media(max-height:560px)]:mt-2 flex h-[50px] items-center justify-center">
              <Controls
                distance={distance}
                resize={(value) => {
                  const length = Math.max(50, Math.min(135, value));
                  setDistance(length);
                  setArm(constrainArm(arm, length));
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
      <footer className="mx-auto flex w-[min(86vw,85dvh,560px)] [@media(max-height:560px)]:w-[min(86vw,66dvh)] items-center gap-3 py-5 [@media(max-height:560px)]:py-1">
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
          className={control + " text-tool-active"}
          aria-label={step === "html" ? labels.finish : STRINGS.player.next}
          onClick={() => go(index + 1)}
        >
          {step === "html" ? <Check /> : <ArrowRight />}
        </button>
      </footer>
    </dialog>
  );
}
