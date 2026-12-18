import { useContext, useEffect, useState } from "react";
import { Circle, Download, X } from "lucide-react";
import { STRINGS } from "../../assets/strings.js";
import { Recorded } from "./film";
import { movie, videoConfig } from "./movie";
import type { Take } from "./take";

const s = STRINGS.player;
export type Recording = { take: Take; stop?: number };

export function VideoControls({ recording, start, clear, name }: {
  recording?: Recording; start: () => void; clear: () => void; name: string;
}) {
  const projector = useContext(Recorded);
  const [supported, enable] = useState(false);
  const [attempt, retry] = useState(0);
  const [progress, report] = useState(0);
  const [url, ready] = useState("");
  useEffect(() => {
    if (projector && typeof VideoEncoder !== "undefined")
      void VideoEncoder.isConfigSupported(videoConfig).then(c => enable(!!c.supported)).catch(() => enable(false));
  }, [projector]);
  useEffect(() => {
    ready("");
    report(0);
    if (!recording?.stop || !projector) return;
    const controller = new AbortController();
    let link = "";
    void movie(projector, recording.take, recording.stop, controller.signal, percent => {
      if (!controller.signal.aborted) report(percent);
    }).then(blob => {
      if (!controller.signal.aborted) ready(link = URL.createObjectURL(blob));
    }).catch(error => {
      if (controller.signal.aborted) return;
      console.error(error);
      report(-1);
    });
    return () => {
      controller.abort();
      if (link) URL.revokeObjectURL(link);
    };
  }, [projector, recording, attempt]);
  if (!projector) return null;
  if (!recording) return <button disabled={!supported} title={supported ? s.recordHint : s.videoUnavailable}
    className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-tool-hover px-4 py-2 disabled:opacity-50" onClick={start}>
    <Circle size={13} className="text-red-700" fill="currentColor"/>{s.record}
  </button>;
  return <div className="flex items-center justify-between gap-2 text-sm tabular-nums">
    {url ? <a className="flex items-center gap-2 font-medium text-ocean" href={url} download={name + ".mp4"}>
      <Download size={16}/>{s.downloadVideo}</a>
      : progress < 0 ? <>{s.videoFailed}<button className="cursor-pointer text-ocean" onClick={() => retry(attempt+1)}>{s.retryVideo}</button></>
      : <span>{s.encoding} · {progress}%</span>}
    <button className="cursor-pointer p-2" title={s.cancelVideo} onClick={clear}><X size={16}/></button>
  </div>;
}
