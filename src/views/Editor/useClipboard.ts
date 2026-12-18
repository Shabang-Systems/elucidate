import { defaultType, defaultText } from "../../api/style";
import { richText } from "../../api/clipboard/text";
import { useEffect, useRef } from "react";
import { selectIndex, selectOwner } from "../../api/cels/studio";
import { useHotkeys } from "react-hotkeys-hook";
import { captureFragment, preparePaste } from "../../api/clipboard/fragment";
import { encodeSelection, decodeSelection } from "../../api/clipboard/package";
import { readClipboard, writeClipboard } from "../../api/clipboard/transport";
import { importFile } from "../../api/media/import";
import { groupBounds } from "../../api/pivot";
import { slideAt } from "../../api/scene";
import { editScene, setSelection } from "../../api/slides";
import { store } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { createCapture } from "../../components/capture";
import { SHORTCUTS } from "../../shotcuts.js";
import { selectItems } from "./layout";

export function useClipboard(report: (status:string) => void, slideUnderPointer: (canvasOnly: boolean) => string | null) {
  const previous = useRef<ReturnType<typeof preparePaste>["previous"]>(undefined);
  const keys = SHORTCUTS.views.editor;
  const options = { useKey:true, ignoreEventWhen:(event:KeyboardEvent) => event.defaultPrevented ||
    event.isComposing || !!document.querySelector("dialog[open], :popover-open") };
  const failed = (error:unknown) => { console.error(error); report(STRINGS.clipboardFailed); };

  const copy = (event: Event, cut: boolean) => {
    const state = store.getState();
    const { ids,editing } = state.slides.viewport.selection;
    if (!ids.length || editing || state.studio.link || state.studio.playing || state.workspace.presenting || state.focus.gesture) return;
    event.preventDefault();
    const source = ids.some(id => state.slides.slides[id]) ? state.studio.base : state.slides;
    const scene = captureFragment(source, ids);
    const items = selectItems(state).filter(o => scene.objects[o.id] || scene.slides[o.id]);
    const box = groupBounds(items);
    if (!box) return;
    const text = items.every(item => item.content?.kind === "text")
      ? items.map(item => item.content?.kind === "text" && item.content.text).join("\n") : undefined;
    const html = text && items.length === 1
      ? richText(text, items[0].style?.typography ?? defaultType, items[0].style ?? defaultText) : undefined;
    const pad = Math.ceil(Math.max(0, ...items.map(({ style }) =>
      style?.typography?.runs?.reduce((max, r) => Math.max(max, r.strokeWidth ?? 0), style.strokeWidth) ?? style?.strokeWidth ?? 0)) / 2);
    box.x -= pad; box.y -= pad;
    box.width += 2*pad; box.height += 2*pad;
    const capture = createCapture();
    const pixels = capture.render(items,box,Math.min(2,4096/Math.max(box.width,box.height)))
      .then(url => fetch(url)).then(response => response.blob()).finally(capture.dispose);
    void writeClipboard(Promise.all([encodeSelection(scene),pixels]).then(([json,png]) => ({json,png,text,html}))).then(() => {
      if (!cut) return;
      const now = store.getState();
      if (now.workspace.path !== state.workspace.path || now.studio.enabled !== state.studio.enabled ||
          selectOwner(now) !== selectOwner(state) || selectIndex(now) !== selectIndex(state) ||
          now.slides.viewport.selection.editing || ids.some(id =>
            now.slides.objects[id] !== state.slides.objects[id] || now.slides.slides[id] !== state.slides.slides[id])) return;
      store.dispatch(editScene({ type: "deleteItems", ids }));
    }).catch(failed);
  };

  const paste = async (event: Event) => {
    const state = store.getState();
    const { slides, studio, workspace } = state;
    if (slides.viewport.selection.editing || studio.link || studio.playing || workspace.presenting || state.focus.gesture) return;
    const hovered = slideUnderPointer(true);
    event.preventDefault();
    try {
      const {json,png,text} = await readClipboard();
      const {x,y,zoom,selection} = slides.viewport;
      const selected = selection.ids[0];
      const center = {x:(innerWidth/2-x)/zoom, y:(innerHeight/2-y)/zoom};
      const parent = studio.enabled ? studio.slide :
        hovered ?? (slides.slides[selected] ? selected : slides.objects[selected]?.parent ?? slideAt(slides,center));
      const page = parent && slides.slides[parent];
      const point = page ? {x:page.x+page.width/2, y:page.y+page.height/2} : center;
      const current = () => {
        const now = store.getState();
        return now.workspace.path === workspace.path && now.studio.enabled === studio.enabled &&
          !now.studio.link && !now.studio.playing && selectOwner(now) === selectOwner(state) && selectIndex(now) === selectIndex(state);
      };
      if (json) {
        const source = await decodeSelection(json);
        if (!current() || (studio.enabled && source.order.length)) return;
        const {fragment,ids,previous: pasted} = preparePaste(store.getState().slides,source,point,parent,previous.current);
        if (!ids.length) return;
        store.dispatch(editScene({type:"paste",fragment}));
        store.dispatch(setSelection(ids));
        previous.current = pasted;
      } else if (png || text) {
        const edit = png ? await importFile(new File([png],"clipboard.png",{type:png.type}), point) : {
          type:"addObject" as const, id:crypto.randomUUID(), width:360, height:72, pointer:point,
          origin:{x:point.x-180,y:point.y-36}, content:{kind:"text" as const,text:text!},
        };
        if (!current() || edit.type === "importPdf") return;
        store.dispatch(editScene(edit));
        store.dispatch(setSelection([edit.id]));
      }
    } catch (error) { failed(error); }
  };

  useHotkeys(keys.cut, event => copy(event,true), options);
  useHotkeys(keys.copy, event => copy(event,false), options);
  useHotkeys(keys.paste, paste, options);
  useEffect(() => {
    const handle = (event: Event) => {
      const field = document.activeElement;
      if (event.defaultPrevented || document.querySelector("dialog[open], :popover-open") ||
          (field instanceof HTMLElement && (field.isContentEditable || field.matches("input, textarea")))) return;
      if (event.type === "paste") void paste(event);
      else copy(event,event.type === "cut");
    };
    const events = ["cut", "copy", "paste"];
    for (const type of events) window.addEventListener(type,handle);
    return () => { for (const type of events) window.removeEventListener(type,handle); };
  }, [copy,paste]);
}
