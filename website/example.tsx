import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MousePointer2 } from "lucide-react";

// The example moves the same geometry the visitor can grab. Freeze at
// the displayed value on contact, even halfway through a demonstration.
export function useExample(enabled = true) {
  const ref = useRef<HTMLDivElement>(null);
  const [time, setTime] = useState(0);
  const [manual, takeOver] = useState(false);
  useEffect(() => {
    if (manual || !enabled) return;
    const node = ref.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = 0;
    let visible = false;
    const tick = (now: number) => {
      const delta = last ? Math.min(now - last, 50) : 0;
      last = now;
      setTime(value => (value + delta) % 6200);
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (visible && !reduced.matches && !document.hidden && !document.querySelector("dialog[open]"))
        frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    const stop = () => takeOver(true);
    observer.observe(node);
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    document.addEventListener("toggle", sync, true);
    node.addEventListener("pointerdown", stop, true);
    node.addEventListener("keydown", stop, true);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      document.removeEventListener("toggle", sync, true);
      node.removeEventListener("pointerdown", stop, true);
      node.removeEventListener("keydown", stop, true);
    };
  }, [manual, enabled]);
  const t = Math.min(1, Math.max(0, (Math.min(time, 5400 - time) - 650) / 1850));
  return { ref, amount: t * t * (3 - 2 * t), cursor: manual ? 0 : time };
}

export function Cursor({ time, target = ".draggable", scrub = 0 }: { time: number; target?: string; scrub?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  // Place the pointer tip on the rendered target, including SVG viewBox scaling.
  useLayoutEffect(() => {
    const tip = ref.current;
    if (!tip) return;
    const parent = tip.parentElement!;
    const box = parent.querySelector(target)?.getBoundingClientRect();
    tip.hidden = !box;
    if (!box) return;
    const area = parent.getBoundingClientRect();
    tip.style.left = box.left + box.width / 2 - area.left + scrub + "px";
    tip.style.top = box.top + box.height / 2 - area.top + "px";
  }, [time, target, scrub]);
  if (!time || time > 5320) return null;
  const travel = Math.max(0, 1 - time / 520, (time - 4880) / 440);
  return <span ref={ref} className="example-cursor" aria-hidden="true"
    style={{ transform: `translate(${travel*32}px,${travel*42}px) scale(${time > 570 && time < 4840 ? .84 : 1})` }}>
    <MousePointer2 size={32} strokeWidth={1.5} className="fill-ink stroke-white drop-shadow-sm"/>
  </span>;
}
