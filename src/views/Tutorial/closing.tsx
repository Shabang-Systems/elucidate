import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { eased } from "../../api/cels/timing";
import { objectLink } from "../../api/cels/links";
import { defaultText, defaultType } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";
import { TextMorph } from "../../components/animation/text-morph";
import type { Item } from "../../components/scene";

const s = STRINGS.tutorial;
const welcomeDelay = 60;
const lineInterval = 890;
const greetingFade = 300;
const hold = lineInterval * 1.25 - greetingFade;
const line = (text: string): Item => ({
  id: text, kind: "object", content: { kind: "text", text },
  x: 0, y: 0, width: 640, height: 56,
  style: { ...defaultText, fill: "#495972", typography: {
    ...defaultType, font: "Switzer", size: 24, align: "center",
  } },
});
const from = line(s.glad), to = line(s.enjoy);
const morph = { ...objectLink(from, to), mode: "morph", unit: "character", matching: "position" } as const;

export function Closing({ dismiss }: { dismiss: () => void }) {
  const greeting = useRef<SVGSVGElement>(null);
  const [progress, setProgress] = useState<number>();
  useEffect(() => {
    let delay: number, frame: number, disposed = false;
    // Give the greeting the full reading time even if its first paint is late.
    const fade = greeting.current?.getAnimations()[0];
    const pause = () => {
      if (disposed) return;
      delay = window.setTimeout(() => {
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setProgress(1);
        const begin = performance.now();
        const tick = (now: number) => {
          const t = Math.max(0, Math.min(1, (now - begin) / 450));
          setProgress(eased({ ease: "ease" }, t));
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        tick(begin);
      }, hold);
    };
    if (fade) fade.finished.then(pause, pause);
    else pause();
    return () => { disposed = true; clearTimeout(delay); cancelAnimationFrame(frame); };
  }, []);
  return <section className="absolute inset-0 grid place-items-center px-6 text-center">
    <div data-tauri-drag-region className="absolute inset-x-0 top-0 h-10" />
    <div className="w-full max-w-[640px] [container-type:inline-size]">
      <h1 style={{ animationDelay: `${welcomeDelay}ms` }}
        className="flex flex-wrap items-center justify-center gap-x-3 text-[min(3.75cqw,24px)] font-medium tracking-tight motion-safe:animate-[controls-in_320ms_ease-out_both]">
        {s.welcome}
        <span className="inline-flex items-center gap-2.5 font-semibold"><span className="size-4 bg-ocean"/>{STRINGS.files.name}</span>
      </h1>
      <svg ref={greeting} viewBox="0 0 640 56" role="img" aria-label={(progress ?? 0) < .5 ? s.glad : s.enjoy}
        style={{ animationDelay: `${welcomeDelay + lineInterval}ms`, animationDuration: `${greetingFade}ms` }}
        className="-mt-1 w-full motion-safe:animate-[controls-in_ease-out_both]">
        <TextMorph from={from} to={to} leftText={s.glad} rightText={s.enjoy} morph={morph} progress={progress ?? 0} />
      </svg>
      <div className={progress === undefined ? "invisible" : "motion-safe:animate-[controls-in_350ms_ease-out_both]"}>
        <button onClick={dismiss} className="mt-6 inline-flex h-12 cursor-pointer items-center gap-3 rounded-xl bg-ocean px-6 text-lg font-medium text-white hover:brightness-95 motion-safe:animate-[start-pulse_2200ms_ease-in-out_infinite]">
          {s.finish}<ArrowRight size={19}/>
        </button>
      </div>
    </div>
    {progress !== undefined && <footer className="motion-safe:animate-[controls-in_350ms_ease-out_both] absolute inset-x-0 bottom-7 flex flex-wrap items-center justify-center gap-x-3 text-xs text-control-muted">
      <span>{s.copyright}</span><span>{s.license}</span>
    </footer>}
  </section>;
}
