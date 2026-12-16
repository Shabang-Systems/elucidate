import { useEffect, useRef } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import type { ActionCreatorWithPayload } from "@reduxjs/toolkit";
import { SHORTCUTS } from "../shotcuts.js";
import { useAppDispatch, useAppSelector } from "./store";

export function usePanelDismiss<T extends HTMLElement>(
  scope: "minimap" | "undoTree",
  show: ActionCreatorWithPayload<boolean>,
) {
  const dispatch = useAppDispatch();
  const panel = useRef<T>(null);
  const hover = useAppSelector(state => state.focus.hover);

  useHotkeys(SHORTCUTS.components[scope].close, event => {
    if (event.defaultPrevented || event.isComposing) return;
    if (hover && hover !== scope && "close" in SHORTCUTS.components[hover]) return;
    event.preventDefault();
    dispatch(show(false));
  });

  useEffect(() => {
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !panel.current?.contains(event.target)) {
        dispatch(show(false));
      }
    };
    document.addEventListener("pointerdown", dismissOutside, true);
    return () => document.removeEventListener("pointerdown", dismissOutside, true);
  }, [dispatch, show]);

  return panel;
}
