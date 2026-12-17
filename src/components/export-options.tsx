import { useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import { STRINGS } from "../assets/strings.js";
import { useAppDispatch } from "../api/store";
import { exportOptions } from "../api/workspace";
import { runPresentation } from "../api/presentation";

export function ExportOptions({ format }: { format: "pdf" | "pptx" }) {
  const dispatch = useAppDispatch();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="m-auto rounded-xl border border-tray-edge bg-tray text-sm text-tray-icon shadow-tray"
    onClose={() => dispatch(exportOptions(null))}>
    <form method="dialog" className="grid w-64 gap-4 p-4" onSubmit={event => {
      const builds = new FormData(event.currentTarget).has("builds");
      ref.current?.close();
      void runPresentation(format, builds);
    }}>
      <div className="flex items-center justify-between">
        <strong>{STRINGS.player[format]}</strong>
        <button type="button" aria-label={STRINGS.sourceDialog.close} onClick={() => ref.current?.close()}><X size={16}/></button>
      </div>
      <label className="flex items-center gap-2"><input name="builds" type="checkbox" className="accent-ocean"/>{STRINGS.player.builds}</label>
      <button className="justify-self-end rounded-md bg-ocean px-3 py-1 text-white">{STRINGS.player.export}</button>
    </form>
  </dialog>;
}
