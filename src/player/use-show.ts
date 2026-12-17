import { useCallback, useEffect, useMemo, useState } from "react";
import type { Scene } from "../api/scene";
import { beginning, successors, type Cue } from "./sequence";

export type Action = "next" | "previous" | "restart" | "blackout" | "exit" | "branch";
export type Monitor = { current: Cue; next?: Cue; options: Cue[]; black: boolean; canBack: boolean };

export function useShow(deck: Scene, exit: () => void) {
  const [history, visit] = useState(() => [beginning(deck)]);
  const [branch, choose] = useState(0);
  const [black, blank] = useState(false);
  const [review, hold] = useState(false);
  const [progress, seek] = useState(1);
  const current = history[history.length - 1];
  const options = useMemo(() => successors(deck, current), [deck, current]);
  const next = options[branch];
  const running = progress < 1;
  const send = useCallback((command: Action) => {
    if (command === "exit") return exit();
    if (command === "blackout") return blank(value => !value);
    if (command === "branch" && running) return;
    if (command === "branch") return choose(i => (i + 1) % Math.max(1, options.length));
    hold(command === "previous");
    blank(false);
    seek(1);
    if (command === "next" && running) return;
    choose(0);
    if (command === "restart") visit([beginning(deck)]);
    else if (command === "previous") visit(h => h.length > 1 ? h.slice(0, -1) : h);
    else if (next) {
      visit(h => [...h.slice(-4095), next]);
      if (next.duration || next.delay) seek(0);
    }
  }, [deck, exit, next, running, options.length]);
  useEffect(() => {
    if (!running) {
      if (review || !next?.automatic || black || options.length !== 1) return;
      const timer = setTimeout(() => send("next"), 16);
      return () => clearTimeout(timer);
    }
    const start = performance.now() + current.delay * 1000;
    let request = 0;
    const tick = (time: number) => {
      const fraction = time < start ? 0 : current.duration ? Math.min(1, (time - start) / (1000 * current.duration)) : 1;
      seek(fraction);
      if (fraction < 1) request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [current, running, next, send, review, running ? false : black, options.length]);
  const monitor = useMemo(() => ({ current, next, options, black, canBack: history.length > 1 }),
    [current, next, options, black, history.length]);
  return { monitor, progress, send };
}
