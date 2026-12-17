import { MenuItem, Submenu } from "@tauri-apps/api/menu";
import { STRINGS } from "../assets/strings.js";
import { groupCommands, selectGroups } from "./groups";
import { editScene, resetView, setTool, zoomAt } from "./slides";
import { store } from "./store";

const tools = ["slide", "frame", "rectangle", "circle", "line", "sketch", "pen", "bend", "text"] as const;
export const editorCommand = "elucidate:editor-command";

export async function insertMenu() {
  return Submenu.new({ text: STRINGS.menu.insert, items: [
    ...tools.map(tool => ({ text: STRINGS.editor[tool], action: () => {
      if (!store.getState().studio.enabled) store.dispatch(setTool(tool));
    } })),
    ...(["math", "html", "image", "pdf"] as const).map(tool => ({
      text: tool === "math" ? STRINGS.equation.label : STRINGS.media[tool],
      action: () => window.dispatchEvent(new CustomEvent(editorCommand, { detail: tool })),
    })),
  ] });
}

export async function viewCommands(view: Submenu) {
  await view.prepend([
    { text: STRINGS.player.present, action: () => window.dispatchEvent(new CustomEvent(editorCommand, { detail: "present" })) },
    { text: STRINGS.animation.toggle, action: () => window.dispatchEvent(new CustomEvent(editorCommand, { detail: "animation" })) },
    ...(["zoomIn", "zoomOut"] as const).map(key => ({ text: STRINGS.menu[key], action: () =>
      store.dispatch(zoomAt({ origin: { x: innerWidth/2, y: innerHeight/2 }, factor: key === "zoomIn" ? 1.25 : 0.8 })) })),
    { text: STRINGS.tree.reset, action: () => store.dispatch(resetView(innerWidth)) },
  ]);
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
