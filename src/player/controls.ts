import { useEffect } from "react";
import { SHORTCUTS } from "../shotcuts.js";
import type { Action } from "./use-show";

export function usePlayerKeys(send: (action: Action) => void, target: Window | null = window) {
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const field = event.target;
      if (event.defaultPrevented || target?.document.querySelector("dialog[open], :popover-open") || (field instanceof HTMLElement &&
          (field.isContentEditable || field.matches("textarea, input")))) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      const action = Object.entries(SHORTCUTS.views.player).find(([, keys]) =>
        keys.some(key => key === event.key.toLowerCase()))?.[0] as Action | undefined;
      if (!action) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) send(action);
    };
    target?.addEventListener("keydown", key, true);
    return () => target?.removeEventListener("keydown", key, true);
  }, [send, target]);
}
