import { useEffect, useId, useRef } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { Tooltip } from "react-tooltip";
import { Pause, Play, Plus } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { setSelection, editPath } from "../../api/slides";
import { seek, setDesk } from "../../api/cels/studio";
import { insertCel, removeCel } from "../../api/cels/author";
import { hapticTick } from "../../api/haptics";
import { useShortcutScope } from "../../api/useShortcutScope";
import { STRINGS } from "../../assets/strings.js";
import { SHORTCUTS } from "../../shotcuts.js";
import { useCel } from "./use-cel";
import { usePlayback } from "./use-playback";
import { Interval } from "./interval";
import { TransitionPanel } from "./transition-panel";

const s = STRINGS.animation, keys = SHORTCUTS.components.animation;
const frameButton = "relative my-2 grid size-6 cursor-pointer place-items-center rounded-full border border-tray-edge font-medium tabular-nums hover:border-tool-active aria-[current=step]:border-tool-active aria-[current=step]:bg-tool-active aria-[current=step]:text-white";
export const timelineButton = "grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-control disabled:opacity-30 aria-pressed:bg-tool-active aria-pressed:text-tool-selected";

export function FrameButton({ index, current, automatic, name, label, ...props }: {
  index: number;
  current: boolean;
  automatic?: boolean;
  name?: string;
  label?: string;
  onClick: () => void;
}) {
  const title = s.frame + " " + index;
  return <button className={frameButton} aria-current={current ? "step" : undefined}
    aria-label={title} data-cel={index} title={name || title} {...props}>
    {label ?? index}
    {index > 0 && !automatic && <span className="absolute -top-[7px] size-1 rounded-full bg-tool-active" />}
  </button>;
}

export function Timeline() {
  const dispatch = useAppDispatch();
  const { base, playing, progress, inspect, ghosts, focused } = useAppSelector(state => state.studio);
  const { scope, selection, editingPath } = useAppSelector(state => state.slides.viewport);
  const { link, owner, frames, index, modify } = useCel();
  const tooltip = useId();
  const strip = useRef<HTMLDivElement>(null);
  const play = usePlayback();
  useEffect(() => {
    if (playing) {
      dispatch(editPath(null));
      dispatch(setSelection([]));
    }
  }, [playing, dispatch]);
  const focus = useShortcutScope("animation", { activate: "hover" });
  const go = (to: number, insert = false) => {
    if (to < 0) return;
    const create = insert || to > frames.length;
    if (create && link) return;
    dispatch(editPath(null));
    dispatch(setSelection([]));
    if (create) modify(data => { insertCel(data, owner, to - 1); });
    dispatch(seek({ owner, index: to, focused: true, turnSheet: !link }));
    hapticTick();
  };
  const options = { preventDefault: true, ignoreEventWhen: (e: KeyboardEvent) => e.defaultPrevented || e.isComposing };
  const navigation = { ...options, enabled: !selection.ids.length };
  useHotkeys(keys.previous, () => go(index - 1), navigation);
  useHotkeys(keys.next, e => { if (!e.repeat || index < frames.length) go(index + 1); }, navigation);
  useHotkeys(keys.insert, e => { if (!e.repeat) go(index + 1, true); }, navigation);
  useHotkeys(keys.play, e => { if (!e.repeat) play(); }, options);
  useHotkeys(keys.trigger, () => modify(a => {
    const f = link ? a.slideLinks![link] : a.sequences[owner][index - 1];
    f.automatic = !f.automatic;
  }), { ...options, enabled: index > 0 && !editingPath });
  useHotkeys(SHORTCUTS.views.editor.deleteSelection, event => {
    if (event.repeat) return;
    modify(a => removeCel(a, owner, index, base));
    go(Math.max(0, index - 1));
  }, { ...options, enabled: !link && frames.length > 0 && focused && !selection.ids.length });
  useEffect(() => {
    if (inspect !== undefined) return;
    strip.current?.querySelector(`[data-cel="${index}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [index, owner, inspect]);
  return <div data-timeline="" {...focus} aria-label={s.timeline} role="group"
    className="absolute right-3 bottom-6 flex h-[50px] max-w-[calc(100vw-492px)] items-center gap-0.5 rounded-xl border border-tray-edge bg-tray p-1 text-xs text-ink shadow-tray transition-colors data-[shortcut-active=true]:border-scope-focus max-[909px]:right-auto max-[909px]:left-1/2 max-[909px]:w-max max-[909px]:-translate-x-1/2 max-[909px]:max-w-[calc(100vw-24px)]">
    {scope && <span className="absolute bottom-full left-1 mb-1 text-[11px] font-medium text-control-muted">{s.group}</span>}
    <button className={timelineButton} aria-label={playing ? s.pause : s.play} disabled={!frames.length} onClick={play}>
      {playing ? <Pause size={15} /> : <Play size={15} />}
    </button>
    <div className="flex min-w-0 items-center overflow-x-auto px-1 [scrollbar-width:none]" ref={strip}
      onWheel={e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}>
      {[undefined, ...frames].map((frame, i) => <div key={frame?.id ?? owner} className="flex shrink-0 items-center">
        {frame && <Interval at={i} progress={index === i ? progress : undefined} />}
        <FrameButton index={i} name={frame?.name} automatic={frame?.automatic}
          label={link ? STRINGS.routes.endpoints[i] : undefined}
          current={inspect === undefined && progress === undefined && index === i}
          onClick={() => go(i)} />
      </div>)}
    </div>
    {!link && <button className={timelineButton} title={s.next} aria-label={s.next} onClick={() => go(index + 1, true)}><Plus size={16} /></button>}
    <button className={timelineButton} aria-label={s.ghosts} aria-pressed={ghosts}
      data-tooltip-id={tooltip} data-tooltip-content={s.ghosts}
      onClick={() => dispatch(setDesk({ ghosts: !ghosts }))}>
      <ShadowsIcon />
    </button>
    <Tooltip id={tooltip} delayShow={300} />
    {inspect && frames[inspect - 1] && <TransitionPanel key={frames[inspect - 1].id} at={inspect} />}
  </div>;
}

export function ShadowsIcon() {
  return (
      <svg aria-hidden width="22" height="18" viewBox="0 0 22 18" fill="currentColor">
        <circle cx="7" cy="10" r="5" opacity="0.32" />
        <circle cx="15" cy="8" r="5" />
      </svg>
  );
}
