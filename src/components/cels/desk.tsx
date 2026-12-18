import { Eye, Asterisk, Crosshair, Ruler, Link2, Spline } from "lucide-react";
import { canvasPointer as pointer, visibleSlide } from "../../api/visible-slide";
import { useHotkeys } from "react-hotkeys-hook";
import { useEffect, useLayoutEffect, useState } from "react";
import { store, useAppDispatch, useAppSelector } from "../../api/store";
import { enterGroup, fitSlide, restoreCamera, setSelection, setTool } from "../../api/slides";
import { parentSelection, selectGroups } from "../../api/groups";
import { slideAt } from "../../api/scene";
import { setDesk, type AnimationTool } from "../../api/cels/studio";
import { STRINGS } from "../../assets/strings.js";
import { SHORTCUTS } from "../../shotcuts.js";
import { pointers, selectionTools } from "../selection-tools";
import Bottom from "../bottom";
import { objectHierarchy } from "./visibility";
import { selectItemMap } from "../../views/Editor/layout";
import { Timeline } from "./timeline";

const s = STRINGS.animation;
const keys = SHORTCUTS.components.animation;
const actions = [
  { id: "visibility", label: s.visibility, icon: <Eye size={19} /> },
  { id: "connect", label: s.connect, icon: <Link2 size={19} /> },
  { id: "handle", label: s.handle, icon: <Crosshair size={18} /> },
  { id: "measure", label: s.measure, icon: <Ruler size={18} /> },
  { id: "emphasis", label: s.emphasis, icon: <Asterisk size={20} /> },
  { id: "bend", label: STRINGS.editor.bend, icon: <Spline size={20} /> },
] as const;

const routeTools = [pointers[0], selectionTools[1], ...actions.filter(t => t.id === "connect" || t.id === "bend")];
const tools = [...selectionTools, ...actions] as const;
const bindings = [...pointers, selectionTools[1], ...actions];

export function useDesk() {
  const dispatch = useAppDispatch();
  const { enabled, slide, failed } = useAppSelector(state => state.studio);
  const [notice, setNotice] = useState(false);
  useEffect(() => {
    const track = (event: PointerEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
    };
    const clear = () => { pointer.current = null; };
    window.addEventListener("pointermove", track, true);
    window.addEventListener("pointerdown", track, true);
    document.documentElement.addEventListener("pointerleave", clear);
    window.addEventListener("blur", clear);
    return () => {
      clear();
      window.removeEventListener("pointermove", track, true);
      window.removeEventListener("pointerdown", track, true);
      document.documentElement.removeEventListener("pointerleave", clear);
      window.removeEventListener("blur", clear);
    };
  }, []);
  useEffect(() => {
    if (!notice && !failed) return;
    const timer = setTimeout(() => { setNotice(false); dispatch(setDesk({ failed: false })); }, 2200);
    return () => clearTimeout(timer);
  }, [notice, failed, dispatch]);
  useLayoutEffect(() => {
    if (!enabled) return;
    const { x, y, zoom } = store.getState().slides.viewport;
    const fit = () => {
      const box = store.getState().slides.slides[slide];
      if (box) dispatch(restoreCamera(fitSlide(box, innerWidth, innerHeight)));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      dispatch(restoreCamera({ x, y, zoom }));
    };
  }, [dispatch, enabled, slide]);
  const slideUnderPointer = (canvasOnly = false) => {
    const cursor = pointer.current;
    if (!cursor || (canvasOnly && !document.elementFromPoint(cursor.x, cursor.y)?.closest("[data-editor-canvas]"))) return null;
    const { slides } = store.getState();
    const { x, y, zoom } = slides.viewport;
    return slideAt(slides, { x: (cursor.x - x) / zoom, y: (cursor.y - y) / zoom });
  };
  const toggle = async () => {
    const { slides, focus } = store.getState();
    if (focus.gesture) return;
    const { scope } = slides.viewport;
    let owner = slide;
    if (!enabled) {
      const parent = scope && Object.values(slides.objects).find(o => o.groups?.includes(scope))?.parent;
      const target = slideUnderPointer() ?? parent;
      owner = target || await visibleSlide(slides, innerWidth, innerHeight) || "";
      if (!owner) { setNotice(true); return; }
      if (scope) dispatch(enterGroup(undefined));
    }
    dispatch(setTool("select"));
    dispatch(setSelection([]));
    dispatch(setDesk({ enabled: !enabled, link: undefined, endpoint: undefined, slide: owner, playing: false, progress: undefined, tool: undefined, inspect: undefined, focused: false }));
  };
  useHotkeys(SHORTCUTS.views.editor.animation, toggle, {
    preventDefault: true, enableOnContentEditable: true, enableOnFormTags: ["textbox"],
    ignoreEventWhen: e => e.isComposing || e.defaultPrevented || !!document.querySelector("dialog[open]"),
  });
  return { toggle, enabled, slideUnderPointer, notice: failed ? s.failed : notice ? s.noSlide : undefined };
}

export function AnimationDesk({ toggle }: { toggle: () => void }) {
  const dispatch = useAppDispatch();
  const { tool, editingPath, selection, pointerTool } = useAppSelector(state => state.slides.viewport);
  const { link, tool: selected, inspect, progress } = useAppSelector(state => state.studio);
  const choose = (id: AnimationTool | typeof bindings[number]["id"]) => {
    const shared = id === "select" || id === "pan" || id === "resize";
    if (!shared) dispatch(setSelection([]));
    dispatch(setTool(shared ? id : "select"));
    dispatch(setDesk({ tool: shared ? undefined : id, inspect: undefined, progress: undefined, playing: false, focused: false }));
  };
  const options = { preventDefault: true, ignoreEventWhen: (e: KeyboardEvent) => e.defaultPrevented || e.isComposing };
  useHotkeys(bindings.map(t => keys[t.id]), e => {
    const tool = bindings.find(t => keys[t.id] === e.key.toLowerCase());
    if (tool && (!link || routeTools.some(t => t.id === tool.id))) choose(tool.id);
  }, { ...options, useKey: true });
  useHotkeys(keys.leave, e => {
    if (e.repeat) return;
    if (selected === "visibility") {
      const state = store.getState();
      const hovered = state.slides.viewport.hovered;
      if (hovered) {
        const path = objectHierarchy(selectItemMap(state), hovered);
        const parent = path[path.findIndex(([key]) => key === (state.studio.visibilityTarget ?? hovered)) - 1];
        if (parent) {
          dispatch(setDesk({ visibilityTarget: parent[0] }));
          return;
        }
      }
    }
    if (inspect || selected || tool === "resize" || progress !== undefined) choose("select");
    else if (selection.ids.length) {
      const state = store.getState();
      dispatch(setSelection(parentSelection(state.slides, selectGroups(state), selection.ids)));
    }
    else void toggle();
  }, { ...options, enabled: !editingPath });
  return <>
    <Bottom animation toggle={toggle} label={s.tools} tools={link ? routeTools : tools} shortcuts={keys}
      active={selected ?? (tool === "pan" || tool === "resize" ? tool : "select")} recent={[pointerTool]} onSelect={choose} />
    <Timeline />
  </>;
}
