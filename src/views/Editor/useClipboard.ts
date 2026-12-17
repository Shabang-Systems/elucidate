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

export function useClipboard(report: (status:string) => void) {
  const keys = SHORTCUTS.views.editor;
  const options = { useKey:true, ignoreEventWhen:(event:KeyboardEvent) => event.defaultPrevented ||
    event.isComposing || !!document.querySelector("dialog[open], :popover-open") };
  const failed = (error:unknown) => { console.error(error); report(STRINGS.clipboardFailed); };

  useHotkeys(keys.copy, event => {
    const state = store.getState();
    const { ids,editing } = state.slides.viewport.selection;
    if (!ids.length || editing || state.studio.link || state.workspace.presenting) return;
    event.preventDefault();
    const source = ids.some(id => state.slides.slides[id]) ? state.studio.base : state.slides;
    const scene = captureFragment(source, ids);
    const items = selectItems(state).filter(o => scene.objects[o.id] || scene.slides[o.id]);
    const box = groupBounds(items);
    if (!box) return;
    const text = items.every(item => item.content?.kind === "text")
      ? items.map(item => item.content?.kind === "text" && item.content.text).join("\n") : undefined;
    const pad = Math.ceil(Math.max(0,...items.map(o => o.style?.strokeWidth ?? 0))/2);
    box.x -= pad; box.y -= pad;
    box.width += 2*pad; box.height += 2*pad;
    const capture = createCapture();
    const pixels = capture.render(items,box,Math.min(2,4096/Math.max(box.width,box.height)))
      .then(url => fetch(url)).then(response => response.blob()).finally(capture.dispose);
    void writeClipboard(Promise.all([encodeSelection(scene),pixels]).then(([json,png]) => ({json,png,text}))).catch(failed);
  },options);

  useHotkeys(keys.paste, async event => {
    const { slides, studio, workspace } = store.getState();
    if (slides.viewport.selection.editing || studio.enabled || workspace.presenting) return;
    event.preventDefault();
    try {
      const {json,png,text} = await readClipboard();
      const {x,y,zoom,selection} = slides.viewport;
      const selected = selection.ids[0];
      const center = {x:(innerWidth/2-x)/zoom, y:(innerHeight/2-y)/zoom};
      const parent = (slides.slides[selected] && selected) || slides.objects[selected]?.parent || slideAt(slides,center);
      const page = parent && slides.slides[parent];
      const point = page ? {x:page.x+page.width/2, y:page.y+page.height/2} : center;
      const current = () => store.getState().workspace.path === workspace.path && !store.getState().studio.enabled;
      if (json) {
        const source = await decodeSelection(json);
        if (!current()) return;
        const {fragment,ids} = preparePaste(slides,source,point,parent);
        if (!ids.length) return;
        store.dispatch(editScene({type:"paste",fragment}));
        store.dispatch(setSelection(ids));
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
  },options);
}
