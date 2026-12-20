import { StorageAlert } from "../../components/storage-alert";
import { useClipboard } from "./useClipboard";
import { editorCommand } from "../../api/tool-menu";
import { runPresentation } from "../../api/presentation";
import { showTemplates } from "../../api/workspace";
import { Templates } from "../../components/templates";
import { useMedia } from "./useMedia";
import { HtmlEditor } from "../../components/media/html-editor";
import { MathEditor } from "../../components/media/math-editor";
import { useEffect, useState } from "react";
import { CodeXml, Image, FileText, Sigma, Frame, RectangleHorizontal, Circle, PenTool, Spline, Pencil, Slash, SquarePlus, Type } from "lucide-react";
import { useHotkeys } from "react-hotkeys-hook";
import { isTauri } from "@tauri-apps/api/core";
import { joinSelection } from "../../api/menu";
import { canJoin } from "../../api/join";
import { navigate } from "../../api/history";
import { editScene, selectParentFrame, resetView, setTool, showMinimap, zoomAt } from "../../api/slides";
import { store, useAppDispatch, useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { showTree } from "../../api/tree";
import Properties from "../../components/properties";
import { selectionTools } from "../../components/selection-tools";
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

const formats = [
  { id: "html", label: STRINGS.media.html, icon: <CodeXml size={20} aria-hidden /> },
  { id: "image", label: STRINGS.media.image, icon: <Image size={20} aria-hidden /> },
  { id: "pdf", label: STRINGS.media.pdf, icon: <FileText size={20} aria-hidden /> },
] as const;

export const designTools = [
  ...selectionTools,
  { id: "slide", label: STRINGS.editor.slide, icon: <SquarePlus size={20} aria-hidden /> },
  { id: "frame", label: STRINGS.editor.frame, icon: <Frame size={20} aria-hidden /> },
  { label: STRINGS.editor.shapes, options: shapes },
  { label: STRINGS.editor.penTools, options: [
    { id: "pen", label: STRINGS.editor.pen, icon: <PenTool size={20} aria-hidden /> },
    { id: "bend", label: STRINGS.editor.bend, icon: <Spline size={20} aria-hidden /> },
  ] },
  { label: STRINGS.equation.tools, options: [
    { id: "text", label: STRINGS.editor.text, icon: <Type size={20} aria-hidden /> },
    { id: "math", label: STRINGS.equation.label, icon: <Sigma size={20} aria-hidden /> },
  ] },
  { label: STRINGS.media.title, options: formats },
] as const;

const options = {
  // Resolve printable shortcuts through the active keyboard layout, including modifiers.
  useKey: true,
  preventDefault: true,
  ignoreEventWhen: (event: KeyboardEvent) => event.isComposing || event.defaultPrevented,
};

// A literal plus needs a different separator. Keypad and main keyboard minus
// both produce "-", so register the character only once.
function zoomKeys(bindings: readonly string[]) {
  return [...new Set(bindings.map(binding => binding.split("+").join("|")
    .replace(/shift\|equal$/, "shift|+").replace(/equal$/, "=")
    .replace(/add$/, "+").replace(/minus$|subtract$/, "-")))];
}
const zoomIn = zoomKeys(SHORTCUTS.views.editor.zoomIn);
const zoomOut = zoomKeys(SHORTCUTS.views.editor.zoomOut);

export default function Editor() {
  const dispatch = useAppDispatch();
  const { enabled, toggle, notice, slideUnderPointer } = useDesk();
  const media = useMedia();
  useClipboard(media.setStatus, slideUnderPointer);
  const original = useAppSelector(state => media.editor?.id ? state.slides.objects[media.editor.id] : undefined);
  const toolOptions = { ...options, enabled: !enabled };
  const previewing = useAppSelector(state => state.studio.progress !== undefined);
  const animationTool = useAppSelector(state => state.studio.tool);
  const tool = useAppSelector(state => state.slides.viewport.tool);
  const pointerTool = useAppSelector(state => state.slides.viewport.pointerTool);
  const penTool = useAppSelector(state => state.slides.viewport.penTool);
  const shape = useAppSelector(state => state.slides.viewport.shape);
  const selection = useAppSelector(state => state.slides.viewport.selection);
  const templateTarget = useAppSelector(state => state.workspace.templateTarget);
  const joinable = useAppSelector(state => canJoin(state.slides, state.slides.viewport.selection.ids));
  const canStepOut = useAppSelector(state => !state.slides.viewport.scope && selection.ids.length === 1 && !!state.slides.objects[selection.ids[0]]);
  const editingPath = useAppSelector(state => state.slides.viewport.editingPath);
  const gesture = useAppSelector(state => state.focus.gesture);
  const minimapOpen = useAppSelector(state => state.slides.minimapOpen);
  const issue = useAppSelector(state => state.slides.storageIssue);
  const treeOpen = useAppSelector(state => state.tree.open);
  const [heldKey, setHeldKey] = useState<string | null>(null);
  const active = heldKey ? "pan" : tool;

  useHotkeys(SHORTCUTS.views.editor.present, event => {
    if (!event.repeat) void runPresentation("present");
  }, options);
  useHotkeys(SHORTCUTS.views.files.export, () => void runPresentation("html"), { ...options, enabled: !isTauri() });
  const openTemplates = (event: Event) => {
    const repeat = event instanceof KeyboardEvent && event.repeat;
    if (document.querySelector("dialog[open]") && !(templateTarget && repeat)) return;
    // Tab belongs to the canvas even when there is no template target.
    event.preventDefault();
    if (repeat || templateTarget || gesture || selection.ids.length > 1 || document.querySelector(":popover-open")) return;
    const target = selection.ids[0] ?? slideUnderPointer(true);
    if (target) dispatch(showTemplates(target));
  };
  useEffect(() => {
    const run = (event: Event) => {
      const action = (event as CustomEvent).detail;
      if (action === "animation") toggle();
      else if (action === "templates") openTemplates(event);
      else if (action === "present") void runPresentation(action);
      else if (!enabled) media.choose(action);
    };
    // Reserve both Tab bindings before a focused control can swallow the shortcut
    // and leave the browser's default focus traversal in effect.
    const tab = (event: KeyboardEvent) => {
      if (options.ignoreEventWhen(event) || event.metaKey || event.ctrlKey || event.altKey) return;
      const binding = (event.shiftKey ? "shift+" : "") + event.key.toLowerCase();
      if (binding === SHORTCUTS.views.editor.templates) openTemplates(event);
      if (binding !== SHORTCUTS.views.editor.animation || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      if (!event.repeat && !document.querySelector(":popover-open")) void toggle();
    };
    window.addEventListener("keydown", tab, true);
    window.addEventListener(editorCommand, run);
    return () => {
      window.removeEventListener("keydown", tab, true);
      window.removeEventListener(editorCommand, run);
    };
  }, [media, toggle, enabled, openTemplates]);
  useHotkeys(SHORTCUTS.views.editor.toggleMinimap, () => dispatch(showMinimap(!minimapOpen)), { ...options, enabled: !enabled });
  useHotkeys(SHORTCUTS.views.editor.toggleTree, () => dispatch(showTree(!treeOpen)), { ...options, enabled: isTauri() });
  useHotkeys(SHORTCUTS.views.editor.nudge, event => {
    const { slides, workspace, studio } = store.getState();
    if (workspace.presenting || studio.playing || document.querySelector("dialog[open], :popover-open")) return;
    const { ids } = slides.viewport.selection;
    const slide = slides.slides[ids[0]];
    if (slide ? enabled || ids.length !== 1 : !ids.every(id => slides.objects[id])) return;
    event.preventDefault();
    const field = event.key === "ArrowLeft" || event.key === "ArrowRight" ? "x" : "y";
    const value = (event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1) * (event.shiftKey ? 10 : 1);
    if (slide) {
      const origin = { x: slide.x, y: slide.y };
      origin[field] += value;
      dispatch(editScene({ type: "moveSlide", id: ids[0], origin }));
    } else {
      dispatch(editScene({ type: "transformSelection", ids, field, value }));
    }
  }, {
    enabled: !!selection.ids.length && !selection.editing && !editingPath && !gesture && !templateTarget && !previewing,
    ignoreEventWhen: options.ignoreEventWhen,
  }, [enabled]);
  useHotkeys(SHORTCUTS.views.editor.deleteSelection, () => {
    dispatch(editScene({ type: "deleteItems", ids: selection.ids }));
  }, { ...options, enabled: !!selection.ids.length && !selection.editing && !gesture && (active === "select" || active === "resize") }, [selection.ids]);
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
  useHotkeys(SHORTCUTS.views.editor.resize, () => dispatch(setTool("resize")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.pan, () => dispatch(setTool("pan")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.slide, () => dispatch(setTool("slide")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.frame, () => dispatch(setTool("frame")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.rectangle, () => dispatch(setTool("rectangle")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.circle, () => dispatch(setTool("circle")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.line, () => dispatch(setTool("line")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.bend, () => dispatch(setTool("bend")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.pen, () => dispatch(setTool("pen")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.sketch, () => dispatch(setTool("sketch")), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.text, () => { media.setRecent("text"); dispatch(setTool("text")); }, toolOptions);
  useHotkeys(formats.map(({id}) => SHORTCUTS.views.editor[id]), event => {
    const format = formats.find(({id}) => SHORTCUTS.views.editor[id] === event.key.toLowerCase());
    if (format && !event.repeat) media.choose(format.id);
  }, toolOptions);
  useHotkeys(SHORTCUTS.views.editor.math, () => media.choose("math"), toolOptions);
  useHotkeys(SHORTCUTS.views.editor.parentFrame, () => dispatch(selectParentFrame()), {
    ...options, enabled: !enabled && canStepOut && !selection.editing && !editingPath && !gesture && active === "select" && !treeOpen && !minimapOpen,
    ignoreEventWhen: event => options.ignoreEventWhen(event) || !!document.querySelector(":popover-open"),
  });
  useHotkeys(SHORTCUTS.views.editor.cancelPlacement, () => dispatch(setTool("select")), { ...options, enabled: !enabled && tool !== "select" && tool !== "pan" });
  // Space is held and released by physical key, even across a layout change.
  useHotkeys(SHORTCUTS.views.editor.temporaryPan, event => setHeldKey(event.code), { ...options, useKey: false, enabled: !enabled });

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
  const zoomOptions = { ...options, splitKey: "|" };
  useHotkeys(zoomIn, () => zoomBy(1.25), zoomOptions);
  useHotkeys(zoomOut, () => zoomBy(0.8), zoomOptions);
  useHotkeys(SHORTCUTS.views.editor.resetView, () => dispatch(resetView(window.innerWidth)), options);

  return (
    <main onDrop={media.drop} onDragOver={event => {
      if (event.dataTransfer.types.includes("Files")) {
        event.preventDefault();
        event.dataTransfer.dropEffect = enabled ? "none" : "copy";
      }
    }} data-animation={enabled} className="relative h-dvh overflow-hidden bg-canvas">
      {issue && <StorageAlert issue={issue} />}
      {templateTarget && <Templates id={templateTarget} />}
      <Canvas pan={active === "pan"} editSource={media.open} />
      <input hidden ref={media.input} type="file" multiple aria-label={STRINGS.media.title}
        onChange={event => void media.importFiles(Array.from(event.currentTarget.files ?? []))} />
      {media.editor?.kind === "html" && <HtmlEditor source={media.editor.source} width={original?.width} height={original?.height}
        onSave={media.save} onClose={() => media.open(undefined)} />}
      {media.editor?.kind === "math" && <MathEditor source={media.editor.source} fill={original?.style?.fill}
        onSave={media.save} onClose={() => media.open(undefined)} />}
      {media.status && <button role="status" onClick={() => media.setStatus("")}
        className="absolute top-10 left-1/2 -translate-x-1/2 rounded-lg border border-tray-edge bg-tray px-3 py-2 text-xs shadow-tray">{media.status}</button>}
      {notice && <div role="status" className="absolute bottom-22 left-1/2 -translate-x-1/2 rounded-lg border border-tray-edge bg-tray px-3 py-2 text-xs shadow-tray">{notice}</div>}
      {enabled ? <AnimationDesk toggle={toggle} /> : <Bottom toggle={toggle}
        label={STRINGS.editor.tools}
        tools={designTools}
        shortcuts={SHORTCUTS.views.editor}
        active={active}
        recent={[pointerTool, shape, penTool, media.recent, media.format]}
        onSelect={id => {
          if (id === "math" || id === "html" || id === "image" || id === "pdf") return media.choose(id);
          if (id === "text") media.setRecent(id);
          dispatch(setTool(id));
        }}
      />}
      {!previewing && !animationTool && selection.ids.length > 0 && (tool === "select" || tool === "resize") &&
        <Properties key={selection.ids.join(",")} ids={selection.ids} />}
      {treeOpen && <UndoTree />}
    </main>
  );
}
