import { isTauri } from "@tauri-apps/api/core";
import { Menu, Submenu } from "@tauri-apps/api/menu";
import { STRINGS } from "../assets/strings.js";
import { SHORTCUTS } from "../shotcuts.js";
import { navigate } from "./history";
import { showMinimap } from "./slides";
import { showTree } from "./tree";
import { store } from "./store";

const accelerator = (binding: string) => binding.replace("mod+", "CmdOrCtrl+");

if (isTauri()) {
  Menu.default().then(async menu => {
    const items = await menu.items();
    let view: Submenu | undefined;
    let viewIndex = items.length;
    for (const [index, item] of items.entries()) {
      if (!(item instanceof Submenu)) continue;
      const title = await item.text();
      if (title === STRINGS.menu.view) view = item;
      if (title !== "Edit") continue;
      viewIndex = index + 1;

      // Replace Tauri's text-only Undo and Redo, preserving the other native items.
      const commands = (["undo", "redo"] as const).map(command => {
        const binding = SHORTCUTS.views.editor[command];
        return {
          text: STRINGS.editor[command],
          accelerator: accelerator(typeof binding === "string" ? binding : binding[0]),
          action: () => {
            const focus = document.activeElement;
            if (focus instanceof HTMLElement && (focus.isContentEditable || focus.matches("input, textarea"))) {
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
    }

    if (!view) {
      view = await Submenu.new({ text: STRINGS.menu.view });
      await menu.insert(view, viewIndex);
    }
    await view.prepend({
      text: STRINGS.menu.minimap,
      accelerator: accelerator(SHORTCUTS.views.editor.toggleMinimap),
      action: () => store.dispatch(showMinimap(!store.getState().slides.minimapOpen)),
    });
    if (navigator.platform.startsWith("Mac")) await menu.setAsAppMenu();
    else await menu.setAsWindowMenu();
  }).catch(console.error);
}
