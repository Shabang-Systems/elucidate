import { Sparkles, Unlink } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useAppDispatch } from "../../api/store";
import { setDesk } from "../../api/cels/studio";
import type { Keyframe } from "../../api/animation";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { SlideFields } from "./slide-fields";
import { useCel } from "./use-cel";

type Anchor = { id: string; x: number; y: number; dismiss: () => void; animate: () => void };

const s = STRINGS.animation;
export function TransitionPanel({ at, anchor }: { at: number; anchor?: Anchor }) {
  const { link, owner, frame, modify } = useCel(at, anchor?.id);
  const dispatch = useAppDispatch();
  const [draft, setDraft] = useState<number>();
  const close = () => dispatch(setDesk({ inspect: undefined }));
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = panel.current!;
    if (anchor) {
      if (!element.matches(":popover-open")) element.showPopover();
      const place = () => {
        const { offsetHeight: height, offsetWidth: width } = element;
        const top = anchor.y + 10 + height <= innerHeight - 8 ? anchor.y + 10 : anchor.y - height - 10;
        element.style.top = Math.max(8, Math.min(top, innerHeight - height - 8)) + "px";
        element.style.left = Math.max(8, Math.min(anchor.x - width / 2, innerWidth - width - 8)) + "px";
      };
      place();
      const size = new ResizeObserver(place);
      size.observe(element);
      window.addEventListener("resize", place);
      return () => {
        size.disconnect();
        window.removeEventListener("resize", place);
      };
    }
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
  }, [at, anchor?.x, anchor?.y]);
  const update = (patch: Partial<Keyframe>) => modify(a => Object.assign(link ? a.slideLinks![link] : a.sequences[owner][at - 1], patch));
  const position = anchor ? "fixed inset-auto m-0 h-fit content-start auto-rows-max max-h-[calc(100dvh-16px)] open:grid"
    : "absolute bottom-full mb-2 max-[909px]:mb-17 grid max-h-[calc(100dvh-11rem)]";
  return <aside ref={panel} data-properties="" popover={anchor ? "auto" : undefined}
    onToggle={event => { if (event.newState === "closed") anchor?.dismiss(); }}
    className={`${position} w-52 grid-cols-1 gap-2 overflow-auto rounded-xl border border-tray-edge bg-tray p-2 text-xs text-ink shadow-tray`}>
    <div className="grid grid-cols-2 rounded-lg bg-control p-0.5">
      {[false, true].map(auto => <button className="h-6 cursor-pointer rounded-md aria-pressed:bg-tray aria-pressed:text-tool-active aria-pressed:shadow-tray"
        key={String(auto)} aria-pressed={frame.automatic === auto} onClick={() => update({ automatic: auto })}>{auto ? s.automatic : s.click}</button>)}
    </div>
    <div className={link ? "grid grid-cols-[4rem_1fr] items-center gap-2" : "grid grid-cols-2 items-center gap-2"}>
      <span className={link ? "text-control-muted" : "pl-2 text-control-muted"}>{s.delay}</span>
      <NumberField label={s.delay} unit={s.seconds} min={0} max={86400} value={draft ?? frame.delay}
        onChange={(value, preview) => {
          setDraft(preview ? value : undefined);
          if (!preview) update({ delay: value });
        }} />
    </div>
    {!link && <input key={frame.id} className="control min-w-0" aria-label={s.name} placeholder={s.name}
      defaultValue={frame.name} onKeyDown={e => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
        if (e.key === "Escape") e.currentTarget.value = frame.name;
      }} onBlur={e => {
        const name = e.target.value.trim();
        if (name !== frame.name) update({ name });
      }} />}
    {link && <SlideFields id={link} />}
    {link && <div className={anchor ? "grid grid-cols-[1fr_1.75rem] gap-1" : "grid"}>
      <button className="control flex cursor-pointer items-center gap-2" onClick={() => {
        anchor?.dismiss();
        modify(a => {
          delete a.slideLinks![link];
          delete a.transitions[link];
        });
      }}><Unlink size={14}/>{STRINGS.routes.remove}</button>
      {anchor && <button className="control flex cursor-pointer items-center justify-center" onClick={anchor.animate}
        title={s.animate} aria-label={s.animate}><Sparkles size={14}/></button>}
    </div>}
  </aside>;
}
