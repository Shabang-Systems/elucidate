import { listEdit } from "../api/list";
import { ListMarkers } from "./list-markers";
import { displayText } from "../api/references";
import { SHORTCUTS } from "../shotcuts.js";
import { useLayoutEffect, useRef, useState } from "react";
import type { Box } from "../api/scene";
import { measureTextHeight, textLayout, textStyle } from "./text-metrics";
import { defaultType, type ObjectStyle } from "../api/style";
import { useTextEdit } from "./use-text-edit";
import { useAppSelector } from "../api/store";
import { STRINGS } from "../assets/strings.js";

type TextBoxProps = { appearance: ObjectStyle; id: string; box: Box; text: string; interactive?: boolean };

export default function TextBox({ appearance, id, box, text, interactive }: TextBoxProps) {
  const type = appearance.typography ?? defaultType;
  const editing = useAppSelector(state => state.slides.viewport.selection.editing === id);
  const paused = useAppSelector(state => !!state.slides.storageIssue);
  const visible = useAppSelector(state => editing ? text : displayText(text, state.slides));
  const field = useRef<HTMLTextAreaElement>(null);
  const autoSize = useAppSelector(state => {
    const item = state.slides.objects[id];
    return !item?.frame && item?.content.kind === "text" && item.content.autoSize;
  });
  const edit = useTextEdit(id, text, field, editing, autoSize ? type : undefined);
  const caret = useRef(0);
  const bullet = type.bullet !== "none" && type.bullet;
  const [draft, setDraft] = useState(text);
  // The drawing surface can extend past the frame. Never feed the measured
  // line height back into selection bounds, alignment or document geometry.
  const [measured, setMeasured] = useState(0);

  useLayoutEffect(() => {
    const value = field.current?.value ?? visible;
    if (editing) setDraft(value);
    setMeasured(measureTextHeight(value, box.width, type));
  }, [visible, box.width, editing, type]);

  useLayoutEffect(() => {
    const input = field.current;
    if (!input) return;
    input.focus({ preventScroll: true });
    input.setSelectionRange(caret.current, caret.current);
  }, [editing]);

  useLayoutEffect(() => {
    const input = field.current;
    if (input) input.scrollTop = 0;
  }, [box.height, measured]);

  const space = Math.max(0, box.height - measured);
  const style = {
    ...textLayout(type),
    gridArea: "1 / 1",
    color: appearance.fill,
    WebkitTextStroke: `${appearance.strokeWidth}px ${appearance.stroke}`,
    paddingTop: type.vertical === "bottom" ? space : type.vertical === "middle" ? space / 2 : 0,
  };

  return (
    <foreignObject x={box.x} y={box.y} width={box.width} height={Math.max(box.height, measured)} className={`${textStyle} text-text-box`}>
      <div className="grid size-full grid-cols-1 grid-rows-1">
        {bullet && <ListMarkers text={editing ? draft : visible} bullet={bullet} style={style} />}
        {editing ? (
          <textarea readOnly={paused} data-object={id} {...edit} style={style} ref={field} defaultValue={text} aria-label={STRINGS.editor.textBox}
            placeholder={STRINGS.editor.text} spellCheck={false}
            className="pointer-events-auto block size-full appearance-none resize-none overflow-hidden bg-transparent p-0 leading-[inherit] wrap-anywhere whitespace-pre-wrap outline-none select-text placeholder:text-text-placeholder"
            onInput={event => {
              edit.onInput(event);
              if (bullet) setDraft(event.currentTarget.value);
              setMeasured(measureTextHeight(event.currentTarget.value, box.width, type));
            }}
            onPointerDownCapture={event => {
              if (event[SHORTCUTS.components.canvas.duplicate]) event.preventDefault();
              else event.stopPropagation();
            }}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing) return;
              const keys = SHORTCUTS.components.textBox;
              if (bullet && !paused && !event.ctrlKey && !event.metaKey && !event.altKey &&
                  (event.key === keys.indent || event.key === keys.nextItem)) {
                event.preventDefault();
                const input = event.currentTarget;
                const action = event.key === keys.nextItem ? "enter" : event[keys.outdent] ? "outdent" : "indent";
                const change = listEdit(input.value, input.selectionStart, input.selectionEnd, action);
                const direction = input.selectionDirection;
                input.setRangeText(change.insert, change.from, change.to);
                input.setSelectionRange(change.start, change.end, direction);
                input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
                return;
              }
              if (event.key === "Escape") event.currentTarget.value = text;
              if (event.key === "Escape" || (event.key === "Enter" && !event.shiftKey)) {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
          />
        ) : (
          <div style={style} data-object={id}
            className={`size-full cursor-text bg-transparent overflow-hidden wrap-anywhere whitespace-pre-wrap select-none ${interactive ? "pointer-events-auto" : ""} ${text ? "" : "text-text-placeholder"}`}
            onPointerDown={({ clientX, clientY, currentTarget }) => {
              // Measure the visible line before the gesture starts. Only a tap mounts the editor.
              const position = document.caretPositionFromPoint?.(clientX, clientY);
              const range = position ? null : document.caretRangeFromPoint?.(clientX, clientY);
              const node = position?.offsetNode ?? range?.startContainer;
              caret.current = node === currentTarget.firstChild
                ? position?.offset ?? range?.startOffset ?? 0 : text.length;
            }}>
            {visible || STRINGS.editor.text}
          </div>
        )}
      </div>
    </foreignObject>
  );
}
