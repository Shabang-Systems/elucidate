import { useEffect, useState } from "react";
import { Frame, RectangleHorizontal, Circle, Hand, PenTool, Spline, Pencil, Slash, MousePointer2, SquarePlus, Type } from "lucide-react";
import { useHotkeys } from "react-hotkeys-hook";
import { isTauri } from "@tauri-apps/api/core";
import { joinSelection } from "../../api/menu";
import { canJoin } from "../../api/join";
import { navigate } from "../../api/history";
import { editScene, selectParentFrame, resetView, setTool, showMinimap, zoomAt } from "../../api/slides";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { showTree } from "../../api/tree";
import Properties from "../../components/properties";
import Bottom from "../../components/bottom";
import UndoTree from "../../components/undo-tree";
import { SHORTCUTS } from "../../shotcuts.js";
import { AnimationDesk, useDesk } from "../../components/cels/desk";
import Canvas from "./canvas";

const shapes = [
  { id: "rectangle", label: STRINGS.editor.rectangle, icon: <RectangleHorizontal size={20} aria-hidden /> },
  { id: "circle", label: STRINGS.editor.circle, icon: <Circle size={20} aria-hidden /> },
  { id: "line", label: STRINGS.editor.line, icon: <Slash size={18} aria-hidden /> },
  { id: "sketch", label: STRINGS.editor.sketch, icon: <Pencil size={19} aria-hidden /> },
] as const;

const tools = [
  { id: "select", label: STRINGS.editor.select, icon: <MousePointer2 size={20} aria-hidden /> },
  { id: "pan", label: STRINGS.editor.pan, icon: <Hand size={20} aria-hidden /> },
  { id: "slide", label: STRINGS.editor.slide, icon: <SquarePlus size={20} aria-hidden /> },
  { id: "frame", label: STRINGS.editor.frame, icon: <Frame size={20} aria-hidden /> },
  { label: STRINGS.editor.shapes, options: shapes },
  { label: STRINGS.editor.penTools, options: [
    { id: "pen", label: STRINGS.editor.pen, icon: <PenTool size={20} aria-hidden /> },
    { id: "bend", label: STRINGS.editor.bend, icon: <Spline size={20} aria-hidden /> },
  ] },
  { id: "text", label: STRINGS.editor.text, icon: <Type size={20} aria-hidden /> },
] as const;

const options = {
  preventDefault: true,
  ignoreEventWhen: (event: KeyboardEvent) => event.isComposing || event.defaultPrevented,
};



export default function Editor() {
  const dispatch = useAppDispatch();
  const { enabled, toggle, notice } = useDesk();
  const toolOptions = { ...options, useKey: true, enabled: !enabled };
  const previewing = useAppSelector(state => state.studio.progress !== undefined);
  const animationTool = useAppSelector(state => state.studio.tool);
  const tool = useAppSelector(state => state.slides.viewport.tool);
  const penTool = useAppSelector(state => state.slides.viewport.penTool);
  const shape = useAppSelector(state => state.slides.viewport.shape);
  const selection = useAppSelector(state => state.slides.viewport.selection);
  const joinable = useAppSelector(state => canJoin(state.slides, state.slides.viewport.selection.ids));
  const parent = useAppSelector(state => !state.slides.viewport.scope && selection.ids.length === 1 && state.slides.objects[selection.ids[0]]?.frame);
  const editingPath = useAppSelector(state => state.slides.viewport.editingPath);
  const gesture = useAppSelector(state => state.focus.gesture);
  const minimapOpen = useAppSelector(state => state.slides.minimapOpen);
  const issue = useAppSelector(state => state.slides.storageIssue);
  const treeOpen = useAppSelector(state => state.tree.open);
  const [heldKey, setHeldKey] = useState<string | null>(null);
  const active = heldKey ? "pan" : tool;

  useHotkeys(SHORTCUTS.views.editor.toggleMinimap, () => dispatch(showMinimap(!minimapOpen)), options);
  useHotkeys(SHORTCUTS.views.editor.toggleTree, () => dispatch(showTree(!treeOpen)), { ...options, enabled: isTauri() });
  useHotkeys(SHORTCUTS.views.editor.deleteSelection, () => {
    dispatch(editScene({ type: "deleteItems", ids: selection.ids }));
  }, { ...options, enabled: !!selection.ids.length && !selection.editing && !gesture && active === "select" }, [selection.ids]);
  useHotkeys(SHORTCUTS.views.editor.joinPaths, joinSelection, {
    ...options, enabled: !enabled && joinable && !selection.editing && !editingPath && !gesture,
  });
  const historyOptions = { ...options, enableOnContentEditable: true, enableOnFormTags: true,
    ignoreEventWhen: (event: KeyboardEvent) => options.ignoreEventWhen(event) ||
      (event.target instanceof HTMLElement && (event.target.matches("input, textarea") || event.target.isContentEditable) &&
        !event.target.closest("[data-properties], [data-rename], [contenteditable][data-object]")),
  };
  useHotkeys(SHORTCUTS.views.editor.undo, () => dispatch(navigate("undo")), historyOptions);
  useHotkeys(SHORTCUTS.views.editor.redo, () => dispatch(navigate("redo")), historyOptions);
  useHotkeys(SHORTCUTS.views.editor.select, () => dispatch(setTool("select")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.pan, () => dispatch(setTool("pan")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.slide, () => dispatch(setTool("slide")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.frame, () => dispatch(setTool("frame")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.rectangle, () => dispatch(setTool("rectangle")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.circle, () => dispatch(setTool("circle")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.line, () => dispatch(setTool("line")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.bend, () => dispatch(setTool("bend")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.pen, () => dispatch(setTool("pen")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.sketch, () => dispatch(setTool("sketch")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.text, () => dispatch(setTool("text")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.parentFrame, () => dispatch(selectParentFrame()), {
    ...options, enabled: !enabled && !!parent && !selection.editing && !editingPath && !gesture && active === "select" && !treeOpen && !minimapOpen,
    ignoreEventWhen: event => options.ignoreEventWhen(event) || !!document.querySelector(":popover-open"),
  });
  useHotkeys(SHORTCUTS.views.editor.cancelPlacement, () => dispatch(setTool("select")), { ...options, enabled: tool !== "select" && tool !== "pan" });
  useHotkeys(SHORTCUTS.views.editor.temporaryPan, event => setHeldKey(event.code), { ...options, enabled: !enabled });

  useEffect(() => {
    if (!heldKey) return;
    const release = (event: KeyboardEvent | FocusEvent) => {
      if ("code" in event && event.code !== heldKey && event.key !== "Meta") return;
      setHeldKey(null);
    };
    window.addEventListener("keyup", release, true);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keyup", release, true);
      window.removeEventListener("blur", release);
    };
  }, [heldKey]);

  const zoomBy = (factor: number) => dispatch(zoomAt({
    origin: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
    factor,
  }));
  useHotkeys(SHORTCUTS.views.editor.zoomIn, () => zoomBy(1.25), options);
  useHotkeys(SHORTCUTS.views.editor.zoomOut, () => zoomBy(0.8), options);
  useHotkeys(SHORTCUTS.views.editor.resetView, () => dispatch(resetView(window.innerWidth)), options);

  return (
    <main data-animation={enabled} className="relative h-dvh overflow-hidden bg-canvas">
      {issue && <div role="alert" className="absolute inset-0 z-50 flex items-start justify-center pt-4">
        <div className="max-w-full rounded-md border border-tray-edge bg-tray px-3 py-2 text-xs text-crimson shadow-tray">
          {STRINGS.storagePaused}
          <div className="text-ink wrap-anywhere">{issue}</div>
        </div>
      </div>}
      <Canvas pan={active === "pan"} />
      {notice && <div role="status" className="absolute bottom-22 left-1/2 -translate-x-1/2 rounded-lg border border-tray-edge bg-tray px-3 py-2 text-xs shadow-tray">{notice}</div>}
      {enabled ? <AnimationDesk toggle={toggle} /> : <Bottom toggle={toggle}
        label={STRINGS.editor.tools}
        tools={tools}
        shortcuts={SHORTCUTS.views.editor}
        active={active}
        recent={[shape, penTool]}
        onSelect={id => dispatch(setTool(id))}
      />}
      {!previewing && (!animationTool || animationTool === "handle") && selection.ids.length > 0 && tool === "select" &&
        <Properties key={selection.ids.join(",")} ids={selection.ids} />}
      {treeOpen && <UndoTree />}
    </main>
  );
}
