import type { ReactNode } from "react";
import { useAppSelector, useAppDispatch } from "../src/api/store";
import { drawingTools, textTool } from "../src/components/design-tools";
import { selectionTools } from "../src/components/selection-tools";
import { ToolStrip } from "../src/components/bottom";
import { setTool, editScene, editText, editPath, setSelection } from "../src/api/slides";
import { SHORTCUTS } from "../src/shotcuts.js";
import { STRINGS } from "../src/assets/strings.js";
import Canvas from "../src/views/Editor/canvas";

const keys = SHORTCUTS.views.editor;
const tools = [...selectionTools, ...drawingTools, textTool] as const;
const bindings = tools.flatMap<{ id: keyof typeof keys }>(t => "options" in t ? t.options : [t]);

export function Desk({ animate, toggle, present, children }: {
  animate: boolean; toggle: () => void; present?: () => void; children?: ReactNode;
}) {
  const dispatch = useAppDispatch();
  const { tool, pointerTool, shape, penTool, selection, editingPath } = useAppSelector(state => state.slides.viewport);
  const choose = (id: typeof tool) => dispatch(setTool(id));
  return <div className="desk" data-active={tool}
    onWheelCapture={e => { if (!e.ctrlKey) e.stopPropagation(); }}
    onKeyDown={e => {
      if (e.defaultPrevented || e.nativeEvent.isComposing || selection.editing || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const binding = bindings.find(b => keys[b.id] === key);
      if (key === keys.cancelPlacement) {
        dispatch(editPath(null));
        dispatch(editText(null));
        dispatch(setSelection([]));
        choose("select");
      } else if (editingPath) return;
      else if (e.shiftKey && "shift+"+key === keys.animation) toggle();
      else if (keys.deleteSelection.some(k => k === key) && selection.ids.length)
        dispatch(editScene({ type: "deleteItems", ids: selection.ids }));
      else if (!animate && binding) choose(binding.id as Parameters<typeof choose>[0]);
      else return;
      e.preventDefault();
    }}>
    <div className="drawing-surface"><Canvas pan={tool === "pan"}/></div>
    <div className="dock">
      <ToolStrip toggle={() => { choose("select"); toggle(); }} animation={animate} practice={present} label={STRINGS.editor.tools}
        recent={[pointerTool, shape, penTool]} shortcuts={keys}
        active={tool} tools={animate ? selectionTools : tools} onSelect={choose}/>
      {children}
    </div>
  </div>;
}
