import { useEffect, useId, useRef } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { Tooltip } from "react-tooltip";
import { Pause, Play, Plus } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { setSelection, editPath } from "../../api/slides";
import { seek, setDesk } from "../../api/cels/studio";
import { removeCel } from "../../api/cels/author";
import { hapticTick } from "../../api/haptics";
import { useShortcutScope } from "../../api/useShortcutScope";
import { STRINGS } from "../../assets/strings.js";
import { SHORTCUTS } from "../../shotcuts.js";
import { useCel } from "./use-cel";
import { usePlayback } from "./use-playback";
import { Interval } from "./interval";
import { TransitionPanel } from "./transition-panel";

const s = STRINGS.animation, keys = SHORTCUTS.components.animation;
const button = "grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-control disabled:opacity-30 aria-pressed:bg-tool-active aria-pressed:text-tool-selected";

export function Timeline() {
  const dispatch = useAppDispatch();
  const { playing, progress, inspect, ghosts, focused, draft } = useAppSelector(state => state.studio);
  const { scope, selection, editingPath } = useAppSelector(state => state.slides.viewport);
  const { owner, frames, index, modify } = useCel();
  const tooltip = useId();
  const strip = useRef<HTMLDivElement>(null);
  const play = usePlayback();
  useEffect(() => {
    if (playing) {
      dispatch(editPath(null));
      dispatch(setSelection([]));
      dispatch(setDesk({ inspect: undefined }));
    }
  }, [playing, dispatch]);
  const focus = useShortcutScope("animation", { activate: "hover" });
  const go = (to: number, insert = false) => {
    if (to < 0) return;
    const create = insert || to > frames.length;
    if (create && draft) return;
    dispatch(editPath(null));
    dispatch(setSelection([]));
    dispatch(setDesk({ inspect: undefined }));
    dispatch(seek({ owner, index: to, focused: true, draft: create ? crypto.randomUUID() : undefined }));
    hapticTick();
  };
  const options = { preventDefault: true, ignoreEventWhen: (e: KeyboardEvent) => e.defaultPrevented || e.isComposing };
  useHotkeys(keys.previous, () => go(index - 1), options);
  useHotkeys(keys.next, e => { if (!e.repeat || index < frames.length) go(index + 1); }, options);
  useHotkeys(keys.insert, e => { if (!e.repeat) go(index + 1, true); }, options);
  useHotkeys(keys.play, e => { if (!e.repeat) play(); }, options);
  useHotkeys(keys.trigger, () => modify(a => {
    const f = a.sequences[owner][index - 1];
    f.automatic = !f.automatic;
  }), { ...options, enabled: index > 0 && !editingPath });
  useHotkeys(SHORTCUTS.views.editor.deleteSelection, () => {
    if (!draft) modify(a => removeCel(a, owner, index));
    go(index - 1);
  }, { ...options, enabled: index > 0 && focused && !selection.ids.length });
  useEffect(() => {
    strip.current?.querySelector("[aria-current=step]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [index, owner]);
  return <div data-timeline="" {...focus} aria-label={s.timeline} role="group"
    className="absolute right-3 bottom-6 flex h-[50px] max-w-[calc(100vw-535px)] items-center gap-0.5 rounded-xl border border-tray-edge bg-tray p-1 text-xs text-ink shadow-tray transition-colors data-[shortcut-active=true]:border-scope-focus max-[865px]:bottom-21 max-[865px]:max-w-[calc(100vw-24px)]">
    {scope && <span className="absolute bottom-full left-1 mb-1 text-[11px] font-medium text-control-muted">{s.group}</span>}
    <button className={button} aria-label={playing ? s.pause : s.play} disabled={!frames.length} onClick={play}>
      {playing ? <Pause size={15} /> : <Play size={15} />}
    </button>
    <div className="flex min-w-0 items-center overflow-x-auto px-1 [scrollbar-width:none]" ref={strip}
      onWheel={e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}>
      {[undefined, ...frames].map((frame, i) => <div key={frame?.id ?? owner} className="flex shrink-0 items-center">
        {frame && <Interval at={i} progress={index === i ? progress : undefined} />}
        <button className="relative my-2 grid size-6 cursor-pointer place-items-center rounded-full border border-tray-edge font-medium tabular-nums hover:border-tool-active aria-[current=step]:border-tool-active aria-[current=step]:bg-tool-active aria-[current=step]:text-white"
          aria-current={index === i ? "step" : undefined} aria-label={s.frame + " " + i} data-cel={i}
          title={frame?.name || s.frame + " " + i}
          onClick={() => go(i)} onContextMenu={event => {
            event.preventDefault();
            if (!i) return;
            if (draft && i !== index) go(i);
            dispatch(setDesk({ inspect: draft && i > index ? i - 1 : i }));
          }}>{i}
          {frame && !frame.automatic && <span className="absolute -top-[7px] size-1 rounded-full bg-tool-active" />}
        </button>
      </div>)}
    </div>
    <button className={button} title={s.next} aria-label={s.next} onClick={() => go(index + 1, true)}><Plus size={16} /></button>
    <button className={button} aria-label={s.ghosts} aria-pressed={ghosts}
      data-tooltip-id={tooltip} data-tooltip-content={ghosts ? s.hideGhosts : s.showGhosts}
      onClick={() => dispatch(setDesk({ ghosts: !ghosts }))}>
      <svg aria-hidden width="22" height="18" viewBox="0 0 22 18" fill="currentColor">
        <circle cx="5" cy="11" r="4.5" opacity="0.32" />
        <circle cx="17" cy="7" r="4.5" opacity="0.48" />
        <circle cx="11" cy="9" r="4.5" />
      </svg>
    </button>
    <Tooltip id={tooltip} delayShow={300} />
    {inspect && frames[inspect - 1] && <TransitionPanel key={frames[inspect - 1].id} at={inspect} />}
  </div>;
}
