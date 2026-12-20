import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { fontFamilies } from "../api/fonts";
import { missingFonts, useDocumentFonts } from "../api/media/document-fonts";
import { useDeckFonts } from "../api/media/use-deck-fonts";
import { editScene } from "../api/slides";
import { store, useAppDispatch, useAppSelector } from "../api/store";
import { STRINGS } from "../assets/strings.js";
import { FontMenu } from "./ui/font-menu";

const s = STRINGS.missingFonts;

export function DeckFonts({ check }: { check: boolean }) {
  const ready = useDeckFonts();
  const embedded = useDocumentFonts();
  const populated = useAppSelector(({ studio: { base }, slides }) =>
    !slides.storageIssue && !!(base.objectOrder.length || base.library?.templates.length));
  const [missing, setMissing] = useState<ReturnType<typeof missingFonts>>();
  const [choices, choose] = useState<Record<number, string>>({});
  const dialog = useRef<HTMLDialogElement>(null);
  const dispatch = useAppDispatch();

  useEffect(() => {
    if (!check || !ready || !populated || missing) return;
    let current = true;
    void fontFamilies().then(installed => {
      if (current) setMissing(missingFonts(store.getState().studio.base, installed, embedded));
    }).catch(() => {
      // Failed enumeration is not evidence that every font is missing.
      if (current) setMissing([]);
    });
    return () => { current = false; };
  }, [check, ready, populated, missing, embedded]);

  const open = check && populated && !!missing?.length;
  useLayoutEffect(() => { if (open) dialog.current?.showModal(); }, [open]);
  if (!open || !missing) return null;
  return <dialog ref={dialog} aria-label={s.title} onClose={() => setMissing([])}
    onKeyDown={event => event.stopPropagation()}
    className="m-auto w-[28rem] rounded-xl border border-tray-edge bg-tray text-tray-icon shadow-tray backdrop:bg-black/15">
    <h2 className="p-4 text-sm font-semibold">{s.title}</h2>
    <div className="grid max-h-[55vh] gap-2 overflow-auto border-y border-tray-edge p-4 text-xs">
      {missing.map(({ name }, i) => <div key={name} role="group" aria-label={name}
        className="grid grid-cols-2 items-center gap-3">
        <span className="truncate font-medium" title={name}>{name}</span>
        <FontMenu value={choices[i] ?? ""} keep={s.keep} onPreview={() => {}} onCancel={() => {}}
          onChange={font => choose(previous => ({ ...previous, [i]: font }))}/>
      </div>)}
    </div>
    <div className="flex justify-end gap-2 p-3 text-xs font-medium">
      <button className="control px-3" onClick={() => dialog.current?.close()}>{s.skip}</button>
      <button className="rounded-md bg-ocean px-3 py-1.5 text-white disabled:opacity-40"
        disabled={!Object.values(choices).some(Boolean)} onClick={() => {
          const replacements = Object.fromEntries(missing.flatMap(({ keys }, i) =>
            choices[i] ? [...keys].map(key => [key, choices[i]]) : []));
          dispatch(editScene({ type: "replaceFonts", replacements }));
          dialog.current?.close();
        }}>{s.replace}</button>
    </div>
  </dialog>;
}
