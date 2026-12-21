import { invoke } from "@tauri-apps/api/core";
import { CheckMenuItem, MenuItem, NativeIcon, Submenu } from "@tauri-apps/api/menu";
import { SHORTCUTS } from "../shotcuts.js";
import { STRINGS } from "../assets/strings.js";
import { groupCommands, selectGroups } from "./groups";
import { editScene, resetView, setTool, zoomAt } from "./slides";
import { store } from "./store";

const tools = ["slide", "frame", "rectangle", "circle", "line", "sketch", "pen", "bend", "text"] as const;
export const tutorialCommand = "elucidate:tutorial";
export const editorCommand = "elucidate:editor-command";

export async function insertMenu() {
  return Submenu.new({ text: STRINGS.menu.insert, items: [
    ...tools.map(tool => ({ text: STRINGS.editor[tool], action: () => {
      if (!store.getState().studio.enabled) store.dispatch(setTool(tool));
    } })),
    ...(["math", "html", "svg", "image", "pdf"] as const).map(tool => ({
      text: tool === "math" ? STRINGS.equation.label : STRINGS.media[tool],
      action: () => window.dispatchEvent(new CustomEvent(editorCommand, { detail: tool })),
    })),
  ] });
}

export const accelerator = (binding: string) => binding.replace("mod+", "CmdOrCtrl+");

export async function viewCommands(view: Submenu, minimap: CheckMenuItem, links: CheckMenuItem) {
  const keys = SHORTCUTS.views.editor;
  const mac = navigator.platform.startsWith("Mac");
  const command = (detail: "animation" | "present") => {
    if (document.querySelector("dialog[data-tutorial][open]")) {
      window.dispatchEvent(new CustomEvent(tutorialCommand, { detail }));
    } else if (!document.querySelector("dialog[open], :popover-open")) {
      window.dispatchEvent(new CustomEvent(editorCommand, { detail }));
    }
  };
  const zoom = [
    { text: STRINGS.menu.zoomIn, icon: NativeIcon.Add, accelerator: accelerator(keys.zoomIn[0]), factor: 1.25 },
    { text: STRINGS.menu.zoomOut, icon: NativeIcon.Remove, accelerator: accelerator(keys.zoomOut[0]), factor: 0.8 },
  ].map(({ factor, ...item }) => ({ ...item, action: () =>
    store.dispatch(zoomAt({ origin: { x: innerWidth / 2, y: innerHeight / 2 }, factor })) }));
  const separator = { item: "Separator" } as const;
  await view.insert([
    { text: STRINGS.files.window, accelerator: accelerator(SHORTCUTS.views.files.window),
      action: () => void invoke("new_window") },
    separator,
    minimap, links, separator,
    ...zoom,
    { text: STRINGS.menu.reset, icon: NativeIcon.RefreshFreestanding, accelerator: accelerator(keys.resetView),
      action: () => store.dispatch(resetView(innerWidth)) },
    separator,
    { text: STRINGS.menu.switchMode, icon: NativeIcon.FlowView, accelerator: keys.animation,
      action: () => command("animation") },
    { text: STRINGS.player.practice, icon: NativeIcon.RightFacingTriangle, accelerator: accelerator(keys.present[0]),
      action: () => command("present") },
    separator,
    { text: STRINGS.tutorial.title, action: () => window.dispatchEvent(new Event(tutorialCommand)) },
    ...((await view.items()).length ? [separator] : []),
  ].map(item => mac || !("icon" in item) ? item : { ...item, icon: undefined }), 0);
}

export async function groupItem(command: "group" | "ungroup") {
  const selection = () => {
    const state = store.getState();
    const ids = state.slides.viewport.selection.ids;
    const groups = groupCommands(selectGroups(state), ids);
    return { ids, groups, enabled: !state.studio.enabled && !state.workspace.presenting &&
      ids.every(id => !!state.slides.objects[id]) && !!groups[command] };
  };
  let enabled = selection().enabled;
  const item = await MenuItem.new({ text: STRINGS.tree[command], enabled, action: () => {
    const { ids, groups, enabled } = selection();
    if (enabled) store.dispatch(editScene(command === "group"
      ? { type: command, ids, scope: groups.scope, id: crypto.randomUUID() }
      : { type: command, id: groups.ungroup! }));
  } });
  store.subscribe(() => {
    const next = selection().enabled;
    if (enabled !== next) void item.setEnabled(enabled = next);
  });
  return item;
}
