import { STRINGS } from "../assets/strings.js";

export function TransitionStatus({ running }: { running: boolean }) {
  const status = running ? STRINGS.player.playing : STRINGS.player.settled;
  return <span role="img" title={status} aria-label={status}
    className={`size-3 shrink-0 rounded-full ${running ? "bg-presenter-playing" : "bg-presenter-ready"}`}/>;
}
