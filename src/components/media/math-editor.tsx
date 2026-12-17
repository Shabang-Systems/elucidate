import { useEffect, useMemo, useRef, useState } from "react";
import { mathSize } from "../../api/media/math";
import { defaultText } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";
import { MathObject } from "./math";

const s = STRINGS.equation;
type Props = { source?: string; fill?: string; onSave: (source: string) => void; onClose: () => void };

export function MathEditor({ source, fill = defaultText.fill, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(source ?? s.example);
  const size = useMemo(() => {
    try {
      return mathSize(draft);
    } catch {
      return null;
    }
  }, [draft]);
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    panel.querySelector("textarea")?.select();
    return () => panel.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={s.title}
      onCancel={onClose}
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
      className="m-auto w-[min(38rem,94vw)] rounded-xl border border-tray-edge bg-tray text-xs text-ink shadow-tray backdrop:bg-ink/20"
    >
      <h2 className="px-4 py-3 text-sm font-semibold">{s.title}</h2>
      <div className="grid h-40 place-items-center border-y border-tray-edge bg-slide p-5">
        {size ? (
          <svg
            className="max-h-28 max-w-full"
            width={size.width}
            height={size.height}
            viewBox={`0 0 ${size.width} ${size.height}`}
          >
            <MathObject {...size} source={draft} fill={fill} />
          </svg>
        ) : (
          <span role="alert" className="text-crimson">
            {s.error}
          </span>
        )}
      </div>
      <div className="grid gap-3 p-4">
        <textarea
          className="min-h-24 rounded-lg bg-control p-3 font-mono text-sm outline-tool-focus"
          aria-label={s.source}
          value={draft}
          spellCheck={false}
          onChange={(e) => setDraft(e.target.value)}
        />
        <div className="flex items-center gap-2">
          <span className="mr-auto text-control-muted">{s.hint}</span>
          <button className="control cursor-pointer" onClick={onClose}>
            {STRINGS.html.cancel}
          </button>
          <button
            className="cursor-pointer rounded-md bg-tool-active px-3 py-1.5 font-medium text-tool-selected disabled:opacity-40"
            disabled={!size}
            onClick={() => onSave(draft)}
          >
            {source ? STRINGS.html.save : STRINGS.html.insert}
          </button>
        </div>
      </div>
    </dialog>
  );
}
