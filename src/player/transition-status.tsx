import { STRINGS } from "../assets/strings.js";

export function TransitionStatus({ running, remaining }: { running: boolean; remaining?: number }) {
  const status = running ? STRINGS.player.playing : STRINGS.player.settled;
  return <>
    <span role="img" title={status} aria-label={status}
    className={`size-3 shrink-0 rounded-full ${running ? "bg-presenter-playing" : "bg-presenter-ready"}`}/>
    {remaining !== undefined && <span className="shrink-0 text-xs font-medium whitespace-nowrap text-control-muted tabular-nums" role="status">
      {remaining === 1 ? STRINGS.player.oneBuild : STRINGS.player.buildsLeft.replace("{count}", String(remaining))}
    </span>}
  </>;
}
