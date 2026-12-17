import { Asterisk, Crosshair, Ruler, Link2, Spline } from "lucide-react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useHotkeys } from "react-hotkeys-hook";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { store, useAppDispatch, useAppSelector } from "../../api/store";
import { enterGroup, leaveGroup, fitSlide, restoreCamera, setSelection, setTool } from "../../api/slides";
import { slideAt, type Point } from "../../api/scene";
import { setDesk, type AnimationTool } from "../../api/cels/studio";
import { STRINGS } from "../../assets/strings.js";
import { SHORTCUTS } from "../../shotcuts.js";
import { pointers, selectionTools } from "../selection-tools";
import Bottom from "../bottom";
import { Timeline } from "./timeline";

const s = STRINGS.animation;
const keys = SHORTCUTS.components.animation;
const actions = [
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
  const pointer = useRef<Point | null>(null);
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
    const { x, y, zoom, scope } = slides.viewport;
    let owner = slide;
    if (!enabled) {
      const parent = scope && Object.values(slides.objects).find(o => o.groups?.includes(scope))?.parent;
      const target = slideUnderPointer() ?? parent;
      if (target) owner = target;
      else if (isTauri()) owner = await invoke<string | null>("animation_scope", {
        viewport: { x, y, zoom }, width: innerWidth, height: innerHeight,
      }) ?? "";
      else {
        let best = 0;
        owner = "";
        for (const id of slides.order) {
          const box = slides.slides[id];
          const w = Math.min(innerWidth, x + (box.x + box.width) * zoom) - Math.max(0, x + box.x * zoom);
          const h = Math.min(innerHeight, y + (box.y + box.height) * zoom) - Math.max(0, y + box.y * zoom);
          if (w > 0 && h > 0 && w * h >= best) { owner = id; best = w * h; }
        }
      }
      if (!owner) { setNotice(true); return; }
      if (scope && owner !== parent) dispatch(enterGroup(undefined));
    }
    dispatch(setTool("select"));
    dispatch(setSelection([]));
    dispatch(setDesk({ enabled: !enabled, link: undefined, endpoint: undefined, ...(!enabled && { draft: undefined }), slide: owner, playing: false, progress: undefined, tool: undefined, inspect: undefined, focused: false }));
  };
  useHotkeys(SHORTCUTS.views.editor.animation, toggle, {
    preventDefault: true, enableOnContentEditable: true, enableOnFormTags: ["textbox"],
    ignoreEventWhen: e => e.isComposing || e.defaultPrevented || !!document.querySelector("dialog[open]"),
  });
  return { toggle, enabled, slideUnderPointer, notice: failed ? s.failed : notice ? s.noSlide : undefined };
}

export function AnimationDesk({ toggle }: { toggle: () => void }) {
  const dispatch = useAppDispatch();
  const { tool, scope, editingPath, selection, pointerTool } = useAppSelector(state => state.slides.viewport);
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
    if (inspect || selected || tool === "resize" || progress !== undefined) choose("select");
    else if (selection.ids.length) dispatch(setSelection([]));
    else if (scope) dispatch(leaveGroup());
    else void toggle();
  }, { ...options, enabled: !editingPath });
  return <>
    <Bottom animation toggle={toggle} label={s.tools} tools={link ? routeTools : tools} shortcuts={keys}
      active={selected ?? (tool === "pan" || tool === "resize" ? tool : "select")} recent={[pointerTool]} onSelect={choose} />
    <Timeline />
  </>;
}
