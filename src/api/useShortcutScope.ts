import { useEffect, type FocusEvent, type MouseEvent } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { SHORTCUTS } from "../shotcuts.js";
import { activate, release, type Scope } from "./focus";
import { useAppDispatch, useAppSelector } from "./store";

type Options<S extends Scope> = {
  activate?: "click" | "hover";
  handlers?: Partial<Record<keyof typeof SHORTCUTS.components[S], () => void>>;
};

export function useShortcutScope<S extends Scope>(scope: S, options: Options<S> = {}) {
  const dispatch = useAppDispatch();
  const { click, hover, gesture } = useAppSelector(state => state.focus);
  const layer = options.activate ?? "click";
  const active = (gesture ?? hover ?? click) === scope;
  const enter = () => dispatch(activate({ scope, layer }));
  const leave = () => dispatch(release({ scope, layer }));

  useEffect(() => () => {
    dispatch(release({ scope, layer }));
    dispatch(release({ scope, layer: "gesture" }));
  }, [dispatch, scope, layer]);

  const handlers = new Map<string, () => void>();
  for (const action in options.handlers) {
    const handler = options.handlers[action];
    if (handler) handlers.set(String(SHORTCUTS.components[scope][action]), handler);
  }

  // Components run in capture. Unclaimed keys reach the view in the bubble phase.
  useHotkeys([...handlers.keys()], (event, binding) => {
    if (event.defaultPrevented || event.isComposing) return;
    const key = binding.hotkey;
    if (gesture && gesture !== scope) return;
    if (!gesture && layer === "click" && hover &&
      Object.values(SHORTCUTS.components[hover]).some(binding => binding === key)) return;
    event.preventDefault();
    handlers.get(key)?.();
  }, {
    enabled: handlers.size > 0 && (active || click === scope),
    eventListenerOptions: { capture: true },
  });

  const bind = layer === "hover" ? {
    onPointerEnter: enter,
    onPointerLeave: leave,
    // Pressing a floating button should preserve the work surface underneath.
    onMouseDown: (event: MouseEvent<HTMLElement>) => {
      if (click && event.target instanceof Element &&
        !event.target.closest("input, textarea, select, [contenteditable]")) event.preventDefault();
    },
  } : {
    tabIndex: -1,
    onFocus: enter,
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget)) leave();
    },
  };

  return { ...bind, "data-shortcut-active": active };
}
