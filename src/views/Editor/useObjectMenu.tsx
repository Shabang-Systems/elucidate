import { useEffect, useRef, type MouseEvent } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { Group, Ungroup, Trash2 } from "lucide-react";
import { STRINGS } from "../../assets/strings.js";
import { SHORTCUTS } from "../../shotcuts.js";
import { groupCommands, selectGroups } from "../../api/groups";
import { editScene, enterGroup, leaveGroup, setSelection } from "../../api/slides";
import { useAppDispatch, useAppSelector } from "../../api/store";

const keys = SHORTCUTS.views.editor;
const mac = navigator.platform.startsWith("Mac");

export function useObjectMenu(enabled: boolean) {
  const menu = useRef<HTMLDivElement>(null);
  const dispatch = useAppDispatch();
  const groups = useAppSelector(selectGroups);
  const { ids, editing } = useAppSelector(state => state.slides.viewport.selection);
  const blocked = useAppSelector(state => !!state.focus.gesture || !!state.slides.viewport.editingPath);
  const { group, ungroup, scope } = groupCommands(groups, ids);
  const commands = {
    group: { icon: Group, enabled: group, binding: keys.group,
      run: () => dispatch(editScene({ type: "group", id: crypto.randomUUID(), ids, scope })) },
    ungroup: { icon: Ungroup, enabled: !!ungroup, binding: keys.ungroup,
      run: () => ungroup && dispatch(editScene({ type: "ungroup", id: ungroup })) },
    deleteItems: { icon: Trash2, enabled: !!ids.length, binding: keys.deleteSelection[0],
      run: () => dispatch(editScene({ type: "deleteItems", ids })) },
  } as const;
  type Command = keyof typeof commands;
  const run = (command: Command) => {
    menu.current?.hidePopover();
    commands[command].run();
  };
  const options = {
    enabled: enabled && !blocked && !editing, preventDefault: true,
    ignoreEventWhen: (event: KeyboardEvent) => event.isComposing || event.defaultPrevented,
  };
  useHotkeys(keys.group, () => run("group"), { ...options, enabled: options.enabled && group });
  useHotkeys(keys.ungroup, () => run("ungroup"), { ...options, enabled: options.enabled && !!ungroup });
  useHotkeys(keys.leaveGroup, () => dispatch(leaveGroup()), {
    ...options, enabled: options.enabled && !!groups.scope,
    ignoreEventWhen: event => options.ignoreEventWhen(event) || !!document.querySelector(":popover-open"),
  });

  // WebKit light-dismisses an auto popover on the same right-button release.
  useEffect(() => {
    const panel = menu.current!;
    const dismiss = (event: Event) => {
      if (panel.matches(":popover-open") && !panel.contains(event.target as Node)) panel.hidePopover();
    };
    document.addEventListener("pointerdown", dismiss, true);
    window.addEventListener("blur", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      window.removeEventListener("blur", dismiss);
    };
  }, []);

  const open = (event: MouseEvent) => {
    const target = event.target;
    if (!enabled || blocked || !(target instanceof Element) || target.closest("input, textarea")) return;
    const id = target.closest("[data-object]")?.getAttribute("data-object");
    event.preventDefault();
    if (!id && !ids.length) return;
    if (id) {
      const hit = groups.expand([id]);
      if (groups.scope && !groups.inside.has(id)) dispatch(enterGroup(undefined));
      if (!ids.includes(hit[0])) dispatch(setSelection(hit));
    }
    const panel = menu.current!;
    panel.showPopover();
    panel.style.left = Math.max(0, Math.min(event.clientX, innerWidth - panel.offsetWidth)) + "px";
    panel.style.top = Math.max(0, Math.min(event.clientY, innerHeight - panel.offsetHeight)) + "px";
    requestAnimationFrame(() => panel.querySelector<HTMLButtonElement>("button:enabled")?.focus({ preventScroll: true }));
  };

  return { open, panel: <div popover="manual" ref={menu} role="menu"
    onKeyDown={event => {
      const keys = SHORTCUTS.components.objectMenu;
      const panel = event.currentTarget;
      if (event.key === keys.close) {
        event.preventDefault();
        panel.hidePopover();
      } else if (event.key === keys.previous || event.key === keys.next) {
        event.preventDefault();
        const items = [...panel.querySelectorAll<HTMLButtonElement>("button:enabled")];
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        items[(i + (event.key === keys.previous ? -1 : 1) + items.length) % items.length]?.focus();
      }
    }}
    className="fixed inset-auto m-0 w-48 rounded-lg border border-tray-edge bg-tray p-1 text-xs text-ink shadow-tray">
    {(Object.keys(commands) as Command[]).map(key => {
      const { icon: Icon, enabled, binding } = commands[key];
      return <button type="button" role="menuitem" key={key} disabled={!enabled} onClick={() => run(key)}
        className="flex h-8 w-full items-center gap-2 rounded px-2 enabled:hover:bg-tool-hover focus-visible:bg-tool-hover focus-visible:outline-none disabled:opacity-40">
        <Icon size={15} aria-hidden />{STRINGS.tree[key]}
        <kbd aria-hidden className="ml-auto font-sans font-medium text-control-muted">{binding.toUpperCase()
          .replace("MOD+", mac ? "⌘" : "Ctrl+").replace("SHIFT+", mac ? "⇧" : "Shift+").replace("DELETE", "⌫")}</kbd>
      </button>;
    })}
  </div> };
}
