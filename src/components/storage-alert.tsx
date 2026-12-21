import { useEffect, useState } from "react";
import { AlertCircle, Check, Copy, X } from "lucide-react";
import { writeClipboard } from "../api/clipboard/transport";
import { STRINGS } from "../assets/strings.js";

const messages = new Map(Object.entries(STRINGS.storage.messages));

export function StorageAlert({ issue, dismiss }: { issue: string; dismiss?: () => void }) {
  const [feedback, setFeedback] = useState<"copied" | "copyFailed" | null>(null);
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 1800);
    return () => clearTimeout(timer);
  }, [feedback]);
  const label = STRINGS.storage[feedback ?? "copy"];
  const [header, code, underline] = issue.split("\n", 3);
  const match = /^([\w-]+\.(?:org|lisp|json))(?::(\d+):(\d+))?: (.*)$/.exec(header);
  const [, file, line, column, message] = match ?? [];
  const span = line && code !== undefined && /^( *)(\^+)$/.exec(underline ?? "");
  // The reader counts Unicode scalar values. Slice by the same units even if
  // an emoji precedes the error, then let the browser shape the underline.
  const chars = span ? Array.from(code) : [];
  const from = span ? span[1].length : 0;
  const to = span ? from + span[2].length : from;
  const summary = message ? messages.get(message) ?? message : dismiss ? STRINGS.files.error : issue;
  return (
    <div role="alert" className={dismiss
      ? "fixed inset-x-3 top-11 z-50 flex justify-center pointer-events-none"
      : "absolute inset-0 z-50 flex items-start justify-center px-3 pt-11"}>
      <section className="pointer-events-auto max-w-full w-fit overflow-hidden rounded-xl border border-tray-edge bg-tray text-ink text-xs shadow-tray select-text">
        <div className="flex items-center gap-2 px-3 pt-2.5">
          <AlertCircle size={15} className="shrink-0 text-crimson" aria-hidden />
          <strong className="font-semibold">{dismiss ? STRINGS.storage.openFailed : STRINGS.storage.paused}</strong>
          {file && <span className="ml-auto pl-3 font-mono text-control-muted">{line ? [file, line, column].join(":") : file}</span>}
          <button className="rounded p-0.5 hover:bg-tool-hover" title={label} aria-label={label}
            onClick={async () => {
              try {
                await writeClipboard(issue);
                setFeedback("copied");
              } catch {
                setFeedback("copyFailed");
              }
            }}>
            {feedback === "copied" ? <Check size={14}/> : <Copy size={14}/>}
          </button>
          {dismiss && <button className="rounded p-0.5 hover:bg-tool-hover" aria-label={STRINGS.sourceDialog.close} onClick={dismiss}><X size={14}/></button>}
        </div>
        <p className="max-w-lg px-3 pt-1.5 pb-2.5 wrap-anywhere">{summary}</p>
        {feedback === "copyFailed" && <p role="status" className="px-3 pb-2 text-crimson">{label}</p>}
        {span && <div dir="ltr" className="flex items-start gap-3 border-t border-tray-edge/60 bg-canvas px-3 py-2 font-mono leading-6">
          <span aria-hidden className="select-none border-r border-tray-edge pr-3 text-control-muted">{line}</span>
          <code className="min-w-0 whitespace-pre-wrap wrap-anywhere [tab-size:2]">
            {chars.slice(0, from).join("")}
            <mark className="bg-crimson/10 text-ink underline decoration-crimson decoration-2 underline-offset-4">{chars.slice(from, to).join("") || "\u00a0"}</mark>
            {chars.slice(to).join("")}
          </code>
        </div>}
      </section>
    </div>
  );
}
