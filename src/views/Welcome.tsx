import { useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { ArrowUpRight, FilePlus2, FolderOpen, FileInput, Presentation } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../api/store";
import { chooseImport } from "../api/import/picker";
import { chooseDecks, deckName } from "../api/workspace";
import { STRINGS } from "../assets/strings.js";
import { SHORTCUTS, shortcutLabel } from "../shotcuts.js";

const labels = STRINGS.files;
export default function Welcome() {
  const dispatch = useAppDispatch();
  const busy = useAppSelector(state => state.workspace.busy || state.workspace.importing === "busy");
  const [recent,setRecent] = useState<string[]>([]);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isTauri()) return;
    const load = () => void invoke<string[]>("recent_decks").then(setRecent);
    load();
    window.addEventListener("focus",load);
    return () => window.removeEventListener("focus",load);
  },[]);
  useEffect(() => {
    const { previous, next } = SHORTCUTS.components.recent;
    const move = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
          (event.key !== previous && event.key !== next) || document.querySelector("dialog[open]")) return;
      const rows = list.current;
      if (!rows || !(event.target instanceof HTMLElement) ||
          (event.target !== document.body && !rows.contains(event.target))) return;
      const down = event.key === next;
      const row = event.target === document.body
        ? down ? rows.firstElementChild : rows.lastElementChild
        : down ? event.target.nextElementSibling : event.target.previousElementSibling;
      if (!(row instanceof HTMLButtonElement) || row.disabled) return;
      event.preventDefault();
      row.focus();
    };
    window.addEventListener("keydown", move);
    return () => window.removeEventListener("keydown", move);
  },[]);
  return <main className="grid h-dvh place-items-center overflow-auto bg-canvas px-6 py-12 text-ink">
    <section className="w-full max-w-[30rem]">
      <h1 className="mb-7 flex items-center gap-3 text-[2rem] font-semibold tracking-tight"><span aria-hidden="true" className="size-4 bg-ocean" />{labels.name}</h1>
      <div className="grid grid-cols-3 gap-3">
        {([FilePlus2, FolderOpen, FileInput] as const).map((Icon,i) => <button key={i} disabled={busy}
          onClick={i === 2 ? chooseImport : () => dispatch(chooseDecks(!i))}
          className="group flex cursor-pointer flex-col items-start gap-6 rounded-xl border border-tray-edge bg-tray p-4 text-sm font-medium shadow-tray transition-colors hover:border-slide-focus hover:text-slide-focus disabled:opacity-50">
          <Icon size={22} strokeWidth={1.6} />
          <span className="flex w-full items-baseline justify-between">{[labels.create, labels.open, labels.import][i]}
            {i < 2 && <kbd className="text-xs font-medium text-control-muted">{shortcutLabel(i ? SHORTCUTS.views.files.open : SHORTCUTS.views.files.create)}</kbd>}
          </span>
        </button>)}
      </div>
      {!!recent.length && <div className="mt-8">
        <h2 className="mb-2 text-xs font-medium text-control-muted">{labels.recent}</h2>
        <div ref={list} className="max-h-[36vh] overflow-auto border-t border-tray-edge">
          {recent.map(path => <button key={path} title={path} disabled={busy} onClick={() => dispatch(chooseDecks(false,path))}
            className="group flex w-full cursor-pointer items-center gap-3 border-b border-tray-edge py-3 text-left text-sm hover:text-slide-focus focus-visible:bg-tool-hover focus-visible:text-slide-focus focus-visible:outline-offset-[-2px]">
            <Presentation size={16} className="shrink-0"/>
            <span className="min-w-0">
              <span className="block truncate">{deckName(path)}</span>
              <span dir="rtl" className="block truncate text-xs text-control-muted"><bdi dir="ltr">{path.replace(/[^/\\]+$/, "")}</bdi></span>
            </span>
            <ArrowUpRight className="ml-auto shrink-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" size={15} />
          </button>)}
        </div>
      </div>}
    </section>
  </main>;
}
