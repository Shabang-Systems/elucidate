import { Unlink } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useAppDispatch } from "../../api/store";
import { setDesk } from "../../api/cels/studio";
import type { Keyframe } from "../../api/animation";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { LinkTiming } from "./link-timing";
import { useCel } from "./use-cel";

const s = STRINGS.animation;
export function TransitionPanel({ at }: { at: number }) {
  const { data, link, owner, frame, modify } = useCel(at);
  const dispatch = useAppDispatch();
  const [draft, setDraft] = useState<number>();
  const close = () => dispatch(setDesk({ inspect: undefined }));
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = panel.current!;
    const timeline = element.parentElement!;
    const interval = timeline.querySelector<HTMLElement>(`[data-interval="${at}"]`)!;
    const place = () => {
      const box = interval.getBoundingClientRect();
      const left = Math.max(8, Math.min(box.left + box.width / 2 - element.offsetWidth / 2,
        innerWidth - element.offsetWidth - 8));
      element.style.left = left - timeline.getBoundingClientRect().left + "px";
    };
    place();
    timeline.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Element && !element.contains(e.target) && !e.target.closest("[data-interval]")) close();
    };
    document.addEventListener("pointerdown", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      timeline.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [at]);
  const update = (patch: Partial<Keyframe>) => modify(a => Object.assign(link ? a.slideLinks![link] : a.sequences[owner][at - 1], patch));
  return <aside ref={panel} data-properties="" className="absolute bottom-full mb-2 max-[865px]:mb-17 grid max-h-[calc(100dvh-11rem)] w-52 gap-2 overflow-auto rounded-xl border border-tray-edge bg-tray p-2 text-xs shadow-tray">
    <div className="grid grid-cols-2 rounded-lg bg-control p-0.5">
      {[false, true].map(auto => <button className="h-6 cursor-pointer rounded-md aria-pressed:bg-tray aria-pressed:text-tool-active aria-pressed:shadow-tray"
        key={String(auto)} aria-pressed={frame.automatic === auto} onClick={() => update({ automatic: auto })}>{auto ? s.automatic : s.click}</button>)}
    </div>
    <div className="grid grid-cols-2 items-center gap-2">
      <span className="pl-2 text-control-muted">{s.delay}</span>
      <NumberField label={s.delay} unit={s.seconds} min={0} max={86400} value={draft ?? frame.delay}
        onChange={(value, preview) => {
          setDraft(preview ? value : undefined);
          if (!preview) update({ delay: value });
        }} />
    </div>
    {link && <LinkTiming id={data.slideLinks![link].to} />}
    {link && <button className="control flex cursor-pointer items-center gap-2" onClick={() => modify(a => {
      delete a.slideLinks![link];
      delete a.transitions[link];
    })}><Unlink size={14}/>{STRINGS.routes.remove}</button>}
  </aside>;
}
