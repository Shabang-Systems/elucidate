import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { FileUp, X } from "lucide-react";
import { STRINGS } from "../../assets/strings.js";

type Props = {
  language: "math" | "html" | "svg";
  source?: string;
  onChange: (source: string) => void;
  children: ReactNode;
  error?: string;
  disabled: boolean;
  onClose: () => void;
  onSave: () => void;
};

export function SourceDialog({ language, source, onChange, children, error, disabled, onClose, onSave }: Props) {
  const labels = language === "math" ? STRINGS.equation : STRINGS[language];
  const host = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const view = useRef<ReturnType<typeof import("../../../vendor/codemirror/editor.js").mount>>(null);
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    let disposed = false;
    void import("../../../vendor/codemirror/editor.js").then(({ mount }) => {
      if (disposed) return;
      view.current = mount(host.current!, source ?? labels.example, (value) => {
        setFailed(false);
        onChange(value);
      }, language === "math" ? "math" : "html", labels.source, language === "math" && source === undefined);
      view.current.focus();
    });
    return () => {
      disposed = true;
      view.current?.destroy();
      view.current = null;
      panel.close();
    };
  }, [language, labels, source, onChange]);

  return (
    <dialog
      ref={dialog}
      aria-label={labels.title}
      onCancel={onClose}
      onKeyDown={(event) => event.stopPropagation()}
      onKeyUp={(event) => event.stopPropagation()}
      className="m-auto w-[min(70rem,94vw)] rounded-xl border border-tray-edge bg-tray text-xs text-ink shadow-tray backdrop:bg-ink/20"
    >
      <button
        aria-label={STRINGS.sourceDialog.close}
        onClick={onClose}
        className="absolute top-2 right-2 z-10 grid size-6 cursor-pointer place-items-center rounded-md bg-tray/90 text-control-muted hover:bg-tool-hover hover:text-ink"
      >
        <X size={14} aria-hidden />
      </button>
      <div className="grid h-[min(32rem,66vh)] grid-cols-2 border-b border-tray-edge">
        <div ref={host} className="min-h-0 overflow-hidden text-[13px] [&_.cm-editor]:h-full [&_.cm-editor]:outline-none [&_.cm-scroller]:p-2" />
        <div className="grid min-h-0 grid-cols-1 grid-rows-1 place-items-center overflow-hidden border-l border-tray-edge bg-canvas">
          {children}
        </div>
      </div>
      <div className="flex items-center gap-3 px-3 py-2">
        <input
          ref={file}
          type="file"
          hidden
          accept={language === "math" ? ".tex,.latex,text/x-tex" : language === "svg" ? ".svg,image/svg+xml" : ".html,.htm,text/html"}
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
              setFailed(false);
            } catch {
              setFailed(true);
            }
          }}
        />
        <button className="control flex cursor-pointer items-center gap-1.5" onClick={() => file.current?.click()}>
          <FileUp size={14} />
          {STRINGS.sourceDialog.open}
        </button>
        <span role="status" className="text-crimson">{failed ? STRINGS.sourceDialog.error : error}</span>
        <button
          className="ml-auto cursor-pointer rounded-md bg-tool-active px-5 py-1.5 font-medium text-tool-selected disabled:cursor-default disabled:opacity-40"
          disabled={disabled}
          onClick={onSave}
        >
          {STRINGS.sourceDialog.ok}
        </button>
      </div>
    </dialog>
  );
}
