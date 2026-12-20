import { ArrowLeft, ArrowRight, GitBranch, Maximize, SkipBack } from "lucide-react";
import { STRINGS } from "../assets/strings.js";

const s = STRINGS.player;
export const control = "grid size-8 cursor-pointer place-items-center rounded-md hover:bg-tool-hover disabled:opacity-30 [&>svg]:size-4";

export function Transport({ slide, count, canBack, canAdvance, branches, running, send, fullscreen }: {
  slide: number;
  count: number;
  canBack: boolean;
  canAdvance: boolean;
  branches?: number;
  running: boolean;
  send: (action: "restart" | "previous" | "next" | "branch") => void;
  fullscreen?: () => void;
}) {
  return <div className="flex items-center gap-1">
    <button className={control} title={s.restart} onClick={() => send("restart")}><SkipBack/></button>
    <button className={control} title={s.previous} disabled={!canBack} onClick={() => send("previous")}><ArrowLeft/></button>
    <span className="px-2 tabular-nums">{slide} / {count}</span>
    <button className={control} title={s.next} disabled={!canAdvance} onClick={() => send("next")}><ArrowRight/></button>
    {branches !== undefined && branches > 1 &&
      <button className={control} title={s.branch} disabled={running} onClick={() => send("branch")}><GitBranch/></button>}
    <button className={control} title={s.fullscreen} disabled={!fullscreen} onClick={fullscreen}><Maximize/></button>
  </div>;
}
