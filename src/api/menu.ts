import { chooseImport } from "./import/picker";
import { groupItem, viewCommands, insertMenu } from "./tool-menu";
import { runPresentation } from "./presentation";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { chooseDecks, exportOptions, showTemplates } from "./workspace";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { setDesk } from "./cels/studio";
import { CheckMenuItem, Menu, MenuItem, Submenu } from "@tauri-apps/api/menu";
import { STRINGS } from "../assets/strings.js";
import { SHORTCUTS } from "../shotcuts.js";
import { navigate } from "./history";
import { canJoin, joinPaths } from "./join";
import { editScene, showMinimap } from "./slides";
import { showTree } from "./tree";
import { store } from "./store";

const accelerator = (binding: string) => binding.replace("mod+", "CmdOrCtrl+");

export function joinSelection() {
  const { slides, focus, studio } = store.getState();
  if (studio.enabled) return;
  const { selection, editingPath } = slides.viewport;
  const target = document.activeElement;
  if (focus.gesture || editingPath || selection.editing ||
    (target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea")))) return;
  const edit = joinPaths(slides, selection.ids);
  if (edit) store.dispatch(editScene(edit));
}

if (isTauri() && !getCurrentWindow().label.startsWith("presenter-")) {
  Menu.default().then(async menu => {
    const items = await menu.items();
    let file: Submenu | undefined;
    let view: Submenu | undefined;
    let viewIndex = items.length;
    for (const [index, item] of items.entries()) {
      if (!(item instanceof Submenu)) continue;
      const title = await item.text();
      if (title === STRINGS.files.file) file = item;
      if (title === STRINGS.menu.view) view = item;
      if (title !== STRINGS.menu.edit) continue;
      viewIndex = index + 1;

      // Native Edit commands can consume the accelerator before WebKit sees keydown.
      // Keep native editing in text inputs and route canvas actions through the same handlers.
      if (navigator.platform.startsWith("Mac")) {
        for (const [offset, command] of (["cut","copy","paste"] as const).entries()) {
          await item.removeAt(3 + offset);
          await item.insert({
            text: STRINGS.editor[command],
            accelerator: accelerator(SHORTCUTS.views.editor[command]),
            action: () => {
              const field = document.activeElement;
              if (field instanceof HTMLElement && (field.isContentEditable || field.matches("input, textarea"))) {
                void invoke("edit_clipboard", { command });
              } else {
                window.dispatchEvent(new Event(command, { cancelable: true }));
              }
            },
          }, 3 + offset);
        }
      }
      const commands = (["undo", "redo"] as const).map(command => {
        const binding = SHORTCUTS.views.editor[command];
        return {
          text: STRINGS.editor[command],
          accelerator: accelerator(typeof binding === "string" ? binding : binding[0]),
          action: () => {
            const focus = document.activeElement;
            if (focus instanceof HTMLElement && !focus.closest("[data-properties], [data-rename], [contenteditable][data-object]") && (focus.isContentEditable || focus.matches("input, textarea"))) {
              document.execCommand(command);
            } else {
              store.dispatch(navigate(command));
            }
          },
        };
      });
      await item.removeAt(1);
      await item.removeAt(0);
      for (const command of commands.reverse()) await item.prepend(command);
      await item.insert({
        text: STRINGS.tree.title,
        accelerator: accelerator(SHORTCUTS.views.editor.toggleTree),
        action: () => store.dispatch(showTree(!store.getState().tree.open)),
      }, 2);
      const join = await MenuItem.new({
        text: STRINGS.tree.joinPaths,
        accelerator: accelerator(SHORTCUTS.views.editor.joinPaths),
        enabled: false,
        action: joinSelection,
      });
      await item.insert(join, 3);
      await item.insert({ text: STRINGS.templates.title, action: () => {
        const { slides, studio } = store.getState();
        if (!studio.enabled && slides.viewport.selection.ids.length === 1) store.dispatch(showTemplates(slides.viewport.selection.ids[0]));
      } }, 4);
      await item.insert(await groupItem("group"), 5);
      await item.insert(await groupItem("ungroup"), 6);
      let enabled = false;
      const refresh = () => {
        const { slides } = store.getState();
        const next = !slides.viewport.editingPath && canJoin(slides, slides.viewport.selection.ids);
        if (next === enabled) return;
        enabled = next;
        void join.setEnabled(next).catch(console.error);
      };
      refresh();
      store.subscribe(refresh);
    }

    if (!view) {
      view = await Submenu.new({ text: STRINGS.menu.view });
      await menu.insert(view, viewIndex);
    }
    await menu.insert(await insertMenu(), viewIndex);
    await viewCommands(view);
    let animating = store.getState().studio.enabled;
    const minimap = await MenuItem.new({
      enabled: !animating,
      text: STRINGS.menu.minimap,
      accelerator: accelerator(SHORTCUTS.views.editor.toggleMinimap),
      action: () => {
        const { studio, slides } = store.getState();
        if (!studio.enabled) store.dispatch(showMinimap(!slides.minimapOpen));
      },
    });
    const links = await CheckMenuItem.new({
      text: STRINGS.menu.links, enabled: !animating, checked: false,
      action: () => store.dispatch(setDesk({ showLinks: !store.getState().studio.showLinks })),
    });
    await view.prepend(links);
    await view.prepend(minimap);
    store.subscribe(() => {
      const next = store.getState().studio.enabled;
      if (next === animating) return;
      animating = next;
      void links.setEnabled(!next).catch(console.error);
      void minimap.setEnabled(!next).catch(console.error);
    });
    if (!file) {
      file = await Submenu.new({ text: STRINGS.files.file });
      await menu.insert(file, navigator.platform.startsWith("Mac") ? 1 : 0);
    }
    await file.prepend(await Submenu.new({ text: STRINGS.player.export,
      items: (["html", "pdf", "pptx"] as const).map(format => ({
        text: STRINGS.player[format],
        accelerator: format === "html" ? accelerator(SHORTCUTS.views.files.export) : undefined,
        action: () => {
          if (format !== "html" && !navigator.platform.startsWith("Mac")) store.dispatch(exportOptions(format));
          else void runPresentation(format);
        },
      })),
    }));
    await file.prepend({ text: STRINGS.files.import, action: chooseImport });
    for (const key of ["open", "window", "create"] as const) {
      await file.prepend({
        text: STRINGS.files[key], accelerator: accelerator(SHORTCUTS.views.files[key]),
        action: () => {
          if (key === "window") void invoke("new_window");
          else if (!store.getState().workspace.busy) void store.dispatch(chooseDecks(key === "create"));
        },
      });
    }
    if (navigator.platform.startsWith("Mac")) {
      const current = getCurrentWindow();
      const stop = await current.onFocusChanged(({payload}) => { if (payload) void menu.setAsAppMenu(); });
      import.meta.hot?.dispose(stop);
      if (await current.isFocused()) await menu.setAsAppMenu();
    }
    else await menu.setAsWindowMenu();
  }).catch(console.error);
}
