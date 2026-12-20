import { STRINGS } from "../../assets/strings.js";

const frameButton = "relative my-2 grid size-6 cursor-pointer place-items-center rounded-full border border-tray-edge font-medium tabular-nums hover:border-tool-active aria-[current=step]:border-tool-active aria-[current=step]:bg-tool-active aria-[current=step]:text-white";
export const timelineButton = "grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-control disabled:opacity-30 aria-pressed:bg-tool-active aria-pressed:text-tool-selected";

export function FrameButton({ index, current, automatic, name, label, ...props }: {
  index: number;
  current: boolean;
  automatic?: boolean;
  name?: string;
  label?: string;
  onClick: () => void;
}) {
  const title = STRINGS.animation.frame + " " + index;
  return <button className={frameButton} aria-current={current ? "step" : undefined}
    aria-label={title} data-cel={index} title={name || title} {...props}>
    {label ?? index}
    {index > 0 && !automatic && <span className="absolute -top-[7px] size-1 rounded-full bg-tool-active" />}
  </button>;
}

export function ShadowsIcon() {
  return (
      <svg aria-hidden width="22" height="18" viewBox="0 0 22 18" fill="currentColor">
        <circle cx="7" cy="10" r="5" opacity="0.32" />
        <circle cx="15" cy="8" r="5" />
      </svg>
  );
}
