import { useLayoutEffect, useRef, type RefObject } from "react";
import { richText, pastedRuns } from "../api/clipboard/text";
import type { ObjectStyle, Typography } from "../api/style";
import { beforeHistory, beforeSelection } from "../api/history";
import { measureTextSize } from "./text-metrics";
import { editScene, editText, previewTextSize } from "../api/slides";
import { useAppDispatch } from "../api/store";
import { InlineDraft, readSelection, type InlineFormat } from "./inline-editor";
import { listEdit } from "../api/list";
import { SHORTCUTS } from "../shotcuts.js";

// Native controls can borrow focus without dismissing the text draft.
export function useTextEdit(id: string, text: string, field: RefObject<HTMLDivElement | null>, editing: boolean,
  type: Typography, paint: ObjectStyle, autoSize: boolean, caret: RefObject<number>, onDraft: (value: string, type: Typography) => void) {
  const dispatch = useAppDispatch();
  const finished = useRef(false);
  const inTray = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const local = useRef(new InlineDraft(text, type.runs ?? []));
  const save = () => {
    window.clearTimeout(timer.current);
    const draft = local.current;
    const changed = JSON.stringify(draft.runs) !== JSON.stringify(type.runs ?? []);
    if (draft.text.trim() && (draft.text !== text || changed)) {
      const size = autoSize ? measureTextSize(draft.text, { ...type, runs: draft.runs }) : undefined;
      dispatch(editScene({ type: "setText", id, text: draft.text, size, runs: changed ? draft.runs : undefined }));
    }
    dispatch(previewTextSize(undefined));
  };
  const changed = (commit = false) => {
    const draft = local.current;
    const typography = { ...type, runs: draft.runs };
    onDraft(draft.text, typography);
    window.clearTimeout(timer.current);
    if (commit) save();
    else {
      if (autoSize) dispatch(previewTextSize(measureTextSize(draft.text, typography)));
      timer.current = window.setTimeout(save, 350);
    }
  };
  const finish = () => {
    window.clearTimeout(timer.current);
    if (finished.current || !field.current) return;
    finished.current = true;
    if (!local.current.text.trim()) dispatch(editScene({ type: "deleteItems", ids: [id] }));
    else save();
    dispatch(editText(null));
  };

  useLayoutEffect(() => {
    const input = field.current;
    if (!editing || !input) return;
    finished.current = false;
    local.current = new InlineDraft(text, type.runs ?? []);
    input.focus({ preventScroll: true });
    local.current.paint(input, type, caret.current);
    return () => window.clearTimeout(timer.current);
  }, [editing, id]);

  useLayoutEffect(() => {
    const input = field.current;
    if (!editing || !input) return;
    const draft = local.current;
    if (draft.text === text && JSON.stringify(draft.runs) !== JSON.stringify(type.runs ?? [])) {
      draft.runs = type.runs ?? [];
    }
    onDraft(draft.text, { ...type, runs: draft.runs });
    const range = readSelection(input);
    if (range) draft.paint(input, type, range.start, range.end);
    const sync = () => draft.announce(input, type);
    const format = (event: Event) => {
      event.preventDefault();
      if (draft.format(input, type, (event as CustomEvent<InlineFormat>).detail)) changed(true);
    };
    input.addEventListener("elucidate:format", format);
    document.addEventListener("selectionchange", sync);
    sync();
    return () => {
      input.removeEventListener("elucidate:format", format);
      document.removeEventListener("selectionchange", sync);
    };
  }, [editing, id, text, type]);

  useLayoutEffect(() => {
    if (!editing) return;
    const settle = () => {
      if (!text && !local.current.text.trim()) {
        window.clearTimeout(timer.current);
        dispatch(editText(null));
      } else finish();
    };
    window.addEventListener(beforeSelection, finish);
    window.addEventListener(beforeHistory, settle);
    const track = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-templates]")) return;
      inTray.current = target instanceof Element && !!target.closest("[data-properties]");
      if (target instanceof Element && target.closest("[data-handle]")) save();
      else if (!inTray.current && !field.current?.contains(target as Node) && document.activeElement !== field.current) finish();
    };
    const release = () => { inTray.current = false; };
    document.addEventListener("pointerdown", track, true);
    document.addEventListener("pointerup", release, true);
    document.addEventListener("pointercancel", release, true);
    return () => {
      window.removeEventListener(beforeSelection, finish);
      window.removeEventListener(beforeHistory, settle);
      document.removeEventListener("pointerdown", track, true);
      document.removeEventListener("pointerup", release, true);
      document.removeEventListener("pointercancel", release, true);
    };
  }, [editing, id, text, type]);

  const copySelection = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const field = event.currentTarget;
    const range = readSelection(field);
    if (!field.isContentEditable || !range || range.start === range.end) return;
    const { start, end } = range;
    const draft = local.current;
    event.preventDefault();
    event.clipboardData.setData("text/plain", draft.text.slice(start,end));
    event.clipboardData.setData("text/html", richText(draft.text, { ...type, runs: draft.runs }, paint, start, end));
    if (event.type === "cut") {
      draft.replace(start, end, "");
      draft.paint(field, type, start);
      changed();
    }
  };

  return {
    onCopy: copySelection,
    onCut: copySelection,
    onInput(event: React.FormEvent<HTMLDivElement>) {
      window.clearTimeout(timer.current);
      if ((event.nativeEvent as InputEvent).isComposing) return;
      local.current.reconcile(event.currentTarget, type);
      changed();
    },
    onCompositionEnd(event: React.CompositionEvent<HTMLDivElement>) {
      local.current.reconcile(event.currentTarget, type);
      changed();
    },
    onPaste(event: React.ClipboardEvent<HTMLDivElement>) {
      event.preventDefault();
      if (!event.currentTarget.isContentEditable) return;
      const range = readSelection(event.currentTarget);
      if (!range) return;
      const insert = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
      if (!insert) return;
      const runs = pastedRuns(event.clipboardData.getData("text/html"), insert, range.start);
      local.current.replace(range.start, range.end, insert, runs);
      local.current.paint(event.currentTarget, type, range.start + insert.length);
      changed();
    },
    onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
      if (event.nativeEvent.isComposing || !event.currentTarget.isContentEditable) return;
      const keys = SHORTCUTS.components.textBox;
      const input = event.currentTarget, draft = local.current;
      if (event.key === keys.unfocus) {
        event.stopPropagation();
        event.preventDefault();
        input.blur();
        return;
      }
      const bullet = type.bullet && type.bullet !== "none";
      const nesting = bullet && (event.metaKey || event.ctrlKey) && !event.altKey &&
        (event.key === keys.indent || event.key === keys.outdent);
      if (event.key !== keys.nextItem && !nesting) return;
      const range = readSelection(input);
      if (!range) return;
      event.preventDefault();
      const { start, end } = range;
      const action = event.key === keys.nextItem ? "enter" : event.key === keys.outdent ? "outdent" : "indent";
      const change = bullet ? listEdit(draft.text, start, end, action, event[keys.continuation]) :
        { from: start, to: end, insert: "\n", start: start + 1, end: start + 1 };
      if (action === "enter") draft.replace(change.from, change.to, change.insert);
      else {
        // Indent only the prefixes, preserving emphasis in each list item.
        const lines = draft.text.slice(change.from, change.to).split("\n");
        let offset = change.to;
        for (const line of lines.reverse()) {
          offset -= line.length;
          if (action === "indent") draft.replace(offset, offset, "\t");
          else if (line.startsWith("\t")) draft.replace(offset, offset + 1, "");
          offset--;
        }
      }
      draft.paint(input, type, change.start, change.end);
      changed();
    },
    onFocus: () => { inTray.current = false; },
    onBlur: (event: React.FocusEvent<HTMLDivElement>) => {
      // A new, empty box can receive a template before its first keystroke.
      if (event.relatedTarget?.closest("[data-templates]") || document.querySelector("[data-templates][open]")) save();
      else if (!inTray.current && !event.relatedTarget?.closest("[data-properties]")) finish();
    },
  };
}
