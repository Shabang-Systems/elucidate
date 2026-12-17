import { useEffect, useRef, useState } from "react";
import { FileUp, X } from "lucide-react";
import { STRINGS } from "../../assets/strings.js";
import { sanitizeHtml } from "../../api/media/html";
import { HtmlObject, type HtmlProps } from "./html";

type Props = Partial<HtmlProps> & {
  onSave: (source: string) => void;
  onClose: () => void;
};

const s = STRINGS.html;

export function HtmlEditor({ source, width = 640, height = 360, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const view = useRef<ReturnType<typeof import("../../../vendor/codemirror/editor.js").mount>>(null);
  const [initial] = useState(source || s.example);
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState(false);
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    let disposed = false;
    void import("../../../vendor/codemirror/editor.js").then(({ mount }) => {
      if (disposed) return;
      view.current = mount(host.current!, initial, setDraft);
      view.current.focus();
    });
    return () => {
      disposed = true;
      view.current?.destroy();
      view.current = null;
      panel.close();
    };
  }, [initial]);

  return (
    <dialog
      ref={dialog}
      aria-label={s.title}
      onCancel={onClose}
      onKeyDown={(event) => event.stopPropagation()}
      onKeyUp={(event) => event.stopPropagation()}
      className="m-auto w-[min(70rem,94vw)] rounded-xl border border-tray-edge bg-tray text-xs text-ink shadow-tray backdrop:bg-ink/20"
    >
      <button
        aria-label={s.cancel}
        onClick={onClose}
        className="absolute top-2 right-2 z-10 grid size-6 cursor-pointer place-items-center rounded-md bg-tray/90 text-control-muted hover:bg-tool-hover hover:text-ink"
      >
        <X size={14} aria-hidden />
      </button>
      <div className="grid h-[min(32rem,66vh)] grid-cols-2 border-b border-tray-edge">
        <div
          ref={host}
          role="group"
          aria-label={s.source}
          className="min-h-0 overflow-hidden text-[13px] [&_.cm-editor]:h-full [&_.cm-editor]:outline-none [&_.cm-scroller]:p-2"
        />
        <div className="grid min-h-0 place-items-center overflow-hidden border-l border-tray-edge bg-canvas">
          <svg className="size-full" viewBox={`0 0 ${width} ${height}`}>
            <HtmlObject source={draft} width={width} height={height} />
          </svg>
        </div>
      </div>
      <div className="flex items-center gap-3 px-3 py-2">
        <input
          ref={file}
          type="file"
          hidden
          accept=".html,.htm,text/html"
          onChange={async (event) => {
            const selected = event.currentTarget.files?.[0];
            if (!selected) return;
            event.currentTarget.value = "";
            try {
              const insert = await selected.text();
              const editor = view.current;
              if (!editor) return;
              editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert } });
              editor.focus();
              setError(false);
            } catch {
              setError(true);
            }
          }}
        />
        <button className="control flex cursor-pointer items-center gap-1.5" onClick={() => file.current?.click()}>
          <FileUp size={14} />
          {s.open}
        </button>
        <span role="status" className="mr-auto text-control-muted">
          {error && s.error}
        </span>
        <button
          className="cursor-pointer rounded-md bg-tool-active px-5 py-1.5 font-medium text-tool-selected"
          disabled={!draft.trim()}
          onClick={() => {
            const clean = sanitizeHtml(draft).trim();
            if (clean) onSave(clean);
            else setError(true);
          }}
        >
          {s.ok}
        </button>
      </div>
    </dialog>
  );
}
