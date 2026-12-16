import { useLayoutEffect, useEffect, useRef, type RefObject } from "react";
import type { Typography } from "../api/style";
import { beforeHistory } from "../api/history";
import { measureTextSize } from "./text-metrics";
import { editScene, editText, previewTextSize } from "../api/slides";
import { useAppDispatch } from "../api/store";

// Native controls can borrow focus without dismissing the text draft.
export function useTextEdit(id: string, text: string, field: RefObject<HTMLTextAreaElement | null>, editing: boolean, autoType?: Typography) {
  const dispatch = useAppDispatch();
  const inTray = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const previous = useRef(text);
  useLayoutEffect(() => {
    const input = field.current;
    if (input && input.value === previous.current && text !== previous.current) {
      const { selectionStart, selectionEnd } = input;
      input.value = text;
      input.setSelectionRange(selectionStart, selectionEnd);
    }
    previous.current = text;
  }, [text, field]);
  useEffect(() => () => window.clearTimeout(timer.current), [editing, id]);

  const save = (value: string) => {
    window.clearTimeout(timer.current);
    if (value.trim() && value !== previous.current) {
      const size = autoType && measureTextSize(value, autoType);
      dispatch(editScene({ type: "setText", id, text: value, size }));
    }
    dispatch(previewTextSize(undefined));
  };

  const finish = () => {
    window.clearTimeout(timer.current);
    const input = field.current;
    if (!input) return;
    const value = input.value;
    if (!value.trim()) dispatch(editScene({ type: "deleteItems", ids: [id] }));
    else save(value);
    dispatch(editText(null));
  };

  useEffect(() => {
    if (!editing) return;
    const settle = () => {
      // An untouched empty box has only the creation edit to undo.
      if (!text && !field.current?.value.trim()) window.clearTimeout(timer.current);
      else finish();
    };
    window.addEventListener(beforeHistory, settle);
    const track = (event: PointerEvent) => {
      const target = event.target;
      inTray.current = target instanceof Element && !!target.closest("[data-properties]");
      // Commit the size under the pointer before applying the first handle delta.
      if (target instanceof Element && target.closest("[data-handle]")) {
        if (field.current) save(field.current.value);
      } else if (!inTray.current && target !== field.current && document.activeElement !== field.current) finish();
    };
    const release = () => { inTray.current = false; };
    document.addEventListener("pointerdown", track, true);
    document.addEventListener("pointerup", release, true);
    document.addEventListener("pointercancel", release, true);
    return () => {
      window.removeEventListener(beforeHistory, settle);
      document.removeEventListener("pointerdown", track, true);
      document.removeEventListener("pointerup", release, true);
      document.removeEventListener("pointercancel", release, true);
    };
  }, [editing, id, text, autoType]);

  return {
    onInput: (event: React.FormEvent<HTMLTextAreaElement>) => {
      window.clearTimeout(timer.current);
      if (autoType) dispatch(previewTextSize(measureTextSize(event.currentTarget.value, autoType)));
      if ((event.nativeEvent as InputEvent).isComposing) return;
      timer.current = window.setTimeout(() => {
        const value = field.current?.value;
        if (value?.trim()) save(value);
      }, 350);
    },
    onFocus: () => { inTray.current = false; },
    onBlur: (event: React.FocusEvent<HTMLTextAreaElement>) => {
      if (!inTray.current && !event.relatedTarget?.closest("[data-properties]")) finish();
    },
  };
}
