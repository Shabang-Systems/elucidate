import { MousePointer2 } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Step } from "./steps";

// Demonstrate the gesture on the actual target. The pointer is decorative and
// never dispatches an edit or changes the pose the learner is working on.
export function Gesture({ step }: { step: Step | "advance" | "export" }) {
  const pointer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = pointer.current!;
    const lesson = node.closest("dialog")!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const surface = lesson.querySelector(".lesson-slide") ?? lesson.querySelector(".lesson-canvas") ?? lesson;
    const selector = step === "place" || step === "draw" ? ".lesson-canvas rect"
      : step === "duration" ? "[data-duration] .control"
      : step === "move" ? "button[data-gesture]"
      : '[data-guide="action"], [data-gesture]';
    let motion: Animation | undefined;
    let waiting = 0;
    // Measure again on every pass. A resize, drag or scrub can move the target
    // without changing its size, so a looping animation would keep stale points.
    const show = () => {
      waiting = 0;
      const target = lesson.querySelector(selector);
      if (!target || !target.getClientRects().length) return;
      node.hidden = false;
      const box = target.getBoundingClientRect();
      const canvas = surface.getBoundingClientRect();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      const at = (a: number, b: number) => `translate(${a}px,${b}px)`;
      const path = [at(step === "place" ? box.x : x, step === "place" ? box.y : y)];
      if (step === "duration") path.push(at(x + 30, y));
      if (step === "connect") {
        const end = surface.querySelector("[data-destination]")!.getBoundingClientRect();
        path.push(at(end.x + end.width / 2, end.y + end.height / 2));
      }
      if (step === "move") path.push(at(canvas.x + canvas.width * (x < canvas.x + canvas.width / 2 ? .75 : .25), y));
      motion?.cancel();
      const last = path[path.length - 1];
      const duration = path.length > 1 ? 3100 : 2300;
      motion = node.animate([
        { transform: path.length > 1 ? path[0] : at(x + 24, y + 30), opacity: .9, offset: 0 },
        { transform: path[0], opacity: .9, offset: .16 },
        ...path.map((transform, i) => ({ transform: transform + (step === "border" ? "" : " scale(.8)"), opacity: .9,
          offset: .23 + .34 * i / Math.max(1, path.length - 1) })),
        { transform: last, opacity: .9, offset: path.length > 1 ? .64 : .32 },
        { transform: last, opacity: 0, offset: path.length > 1 ? .78 : .51 },
        { transform: last, opacity: 0, offset: 1 },
      ], { duration });
      motion.onfinish = show;
    };
    const hide = () => {
      node.hidden = true;
      window.clearTimeout(waiting);
      motion?.cancel();
    };
    const schedule = () => {
      hide();
      waiting = window.setTimeout(show, 650);
    };
    const follow = (e: PointerEvent) => {
      if (e.buttons) return hide();
      const target = lesson.querySelector(selector);
      if (target && (surface !== lesson && surface.contains(target) ? surface : target).contains(e.target as Node)) schedule();
    };
    const resize = new ResizeObserver(() => {
      if (!waiting) show();
    });
    resize.observe(surface);
    resize.observe(lesson);
    // The connection overlay gets its coordinates after its own resize callback.
    const ready = requestAnimationFrame(show);
    lesson.addEventListener("pointermove", follow);
    lesson.addEventListener("pointerdown", hide);
    lesson.addEventListener("pointerup", schedule);
    lesson.addEventListener("pointercancel", schedule);
    return () => {
      hide();
      cancelAnimationFrame(ready);
      resize.disconnect();
      lesson.removeEventListener("pointermove", follow);
      lesson.removeEventListener("pointerdown", hide);
      lesson.removeEventListener("pointerup", schedule);
      lesson.removeEventListener("pointercancel", schedule);
    };
  }, [step]);
  return <div ref={pointer} aria-hidden data-example-cursor="" className="pointer-events-none fixed top-0 left-0 z-[60] origin-top-left opacity-0">
    <MousePointer2 size={24} strokeWidth={1.6} className="-translate-x-1 -translate-y-1 fill-tool-active stroke-white drop-shadow-sm" />
  </div>;
}
