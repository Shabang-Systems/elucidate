import { frameImages, prepareImages, preparePlayback } from "./frames/pictures";
import type { Take } from "./frames/take";
import { Recorded, clipKey, fps, motionFrames, nextFrame } from "./frames/film";
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Scene } from "../api/scene";
import { beginning, cueProgress, previewHistory, samePose, successors, type Cue } from "./sequence";

export type Action = "next" | "previous" | "restart" | "blackout" | "exit" | "branch" | { jump: string };
export type Monitor = { running: boolean; current: Cue; next?: Cue; options: Cue[]; black: boolean; canBack: boolean };

export function useShow(deck: Scene, exit: () => void, {editing = false, start, take}: {editing?: boolean; start?: string | null; take?: Take} = {}) {
  const projector = useContext(Recorded);
  const [history, visit] = useState(() => previewHistory(deck, start));
  const [branch, choose] = useState(0);
  const [black, blank] = useState(false);
  const [review, hold] = useState(false);
  const [progress, seek] = useState(1);
  const current = history[history.length - 1];
  const options = useMemo(() => successors(deck, current), [deck, current]);
  const next = options[branch];
  const running = progress < 1;
  const deadline = useRef(0);
  const displayed = useRef(0);
  useLayoutEffect(() => {
    if (!take) return;
    const last = take[take.length - 1];
    if (last?.cue === current && last.black === black && running === !!last.deadline) return;
    const now = performance.now();
    // A late refresh must not add a hold to the recording. Early skips
    // and changes to blackout still take effect at the actual input time.
    const settled = last?.cue === current && last.black === black && last.deadline && !running;
    const at = Math.max(last?.at ?? now, settled ? Math.min(now, last.deadline) : now);
    take.push({at, cue: current, deadline: running ? last.deadline : 0, black});
  }, [current, running, black, take]);
  const advance = useCallback((target: Cue, start: number, time: number, automatic = false) => {
    // Give the recorder a full tick for every stored pose before the
    // presenter settles or advances automatically. Leave click delays alone.
    const cue = take ? { ...target, duration: motionFrames(target) / fps } : target;
    displayed.current = 0;
    const span = (cue.delay + cue.duration) * 1000;
    deadline.current = start + span;
    if (take) {
      // The live presenter can lag the film. Chain automatic cues to the
      // recorded boundary, keeping at least one tick for consecutive cuts.
      const prior = take[take.length - 1];
      const boundary = prior.deadline || prior.at;
      const at = automatic ? boundary + (span ? 0 : 1000 / fps) : Math.max(start, prior.at);
      take.push({at, cue, deadline: span ? at + span : 0, black: false});
    }
    visit(h => [...h.slice(-4095), cue]);
    // Start the projector at the first stored sample even on a late
    // refresh. nextFrame can catch up through holds without losing motion.
    seek(projector && span ? 0 : cueProgress(cue, deadline.current, time));
  }, [projector, take]);
  const navigation = useRef(0);
  const waiting = useRef(false);
  const preparing = useRef<Promise<void[]> | undefined>(undefined);
  useLayoutEffect(() => {
    if (!projector) return;
    const pending = preparePlayback(projector, deck, current, next);
    preparing.current = pending;
    pending?.then(() => {
      if (preparing.current === pending) preparing.current = undefined;
    });
  }, [projector, deck, current, next]);
  useLayoutEffect(() => () => { navigation.current++; }, [deck]);
  const send = useCallback(async (command: Action) => {
    if (command === "previous" && history.length === 1) return;
    const ticket = ++navigation.current;
    waiting.current = false;
    if (typeof command === "object" && !deck.order.includes(command.jump)) return;
    // Jumps and reverse navigation can land outside the forward preload
    // window. Keep the current slide visible until the destination is ready.
    const target = typeof command === "object" ? { ...beginning(deck), owner:command.jump }
      : command === "restart" ? beginning(deck) : command === "previous" ? history[history.length - 2] : undefined;
    const pending = command === "next" && !running ? preparing.current
      : projector && target && prepareImages(projector, frameImages(projector.film, target));
    if (pending) {
      waiting.current = true;
      await pending;
      if (ticket !== navigation.current) return;
      waiting.current = false;
    }
    if (typeof command === "object") {
      hold(true);
      blank(false);
      choose(0);
      seek(1);
      visit(h => {
        const last = h[h.length - 1];
        if (samePose(last, target!)) return h;
        return [...h.slice(-4095), target!];
      });
      return;
    }
    if (command === "exit") return exit();
    if (command === "blackout") return blank(value => !value);
    if (command === "branch" && running) return;
    if (command === "branch") return choose(i => (i + 1) % Math.max(1, options.length));
    hold(command === "previous");
    blank(false);
    seek(1);
    if (command === "next" && running) return;
    if (command === "previous") {
      const prior = history[history.length - 2];
      const choices = successors(deck, prior);
      choose(Math.max(0, choices.findIndex(c => samePose(c, current))));
      visit(h => h.slice(0, -1));
      return;
    }
    choose(0);
    if (command === "restart") visit([target!]);
    else if (next) {
      const now = performance.now();
      advance(next, now, now);
    }
  }, [deck, exit, next, running, options.length, advance, history, current, projector]);
  useLayoutEffect(() => {
    const automatic = !editing && !review && next?.automatic && !black && options.length === 1;
    if (!running && !automatic) return;
    const frames = projector?.film.clips[clipKey(current)];
    let request = 0;
    const tick = (time: number) => {
      let fraction = running ? cueProgress(current, deadline.current, time) : 1;
      if (frames && running && frames.length > 1) {
        displayed.current = nextFrame(frames, displayed.current, fraction, !!take);
        fraction = displayed.current / (frames.length - 1);
      }
      if (fraction === 1 && automatic) {
        // A timed successor opens on the shared boundary. An instant cut
        // needs a separate refresh so the preceding pose is still visible.
        const ready = !preparing.current && !waiting.current;
        if (ready && (!running || next.delay || next.duration)) {
          advance(next, running ? deadline.current : time, time, true);
          return;
        }
        if (!running) {
          request = requestAnimationFrame(tick);
          return;
        }
        // Paint the final pose while waiting for the next cue's pictures.
      }
      // Both recorded screens paint on the same refresh. React only needs
      // cue boundaries to update the presenter controls and navigation.
      if (projector) for (const show of projector.screens) show(fraction);
      if (!projector || fraction === 1) seek(fraction);
      if (fraction < 1) request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [current, running, next, advance, review, black, options.length, editing, projector, take]);
  const endDelay = deck.animation?.endDelays?.[current.owner];
  useEffect(() => {
    if (editing || running || review || black || options.length || endDelay === undefined) return;
    const timer = window.setTimeout(exit, endDelay * 1000);
    return () => window.clearTimeout(timer);
  }, [current, running, review, black, options.length, endDelay, exit, editing]);
  const monitor = useMemo(() => ({ running, current, next, options, black, canBack: history.length > 1 }),
    [running, current, next, options, black, history.length]);
  return { monitor, progress, send };
}
