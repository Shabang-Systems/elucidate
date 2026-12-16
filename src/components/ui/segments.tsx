import type { ReactNode } from "react";

type Props<T extends string> = {
  label: string;
  mixed?: boolean;
  value: T;
  options: Record<T, [string, ReactNode]>;
  onChange: (value: T) => void;
};

export function Segments<T extends string>({ mixed, label, value, options, onChange }: Props<T>) {
  return <div role="group" aria-label={label} className="flex h-7 flex-1 rounded-md bg-control p-0.5">
    {(Object.keys(options) as T[]).map(key => {
      const [name, icon] = options[key];
      return <button key={key} type="button" title={name} aria-label={name} aria-pressed={!mixed && value === key}
        onClick={() => onChange(key)}
        className="grid flex-1 cursor-pointer place-items-center rounded font-medium hover:bg-tool-hover focus-visible:outline-tool-focus aria-pressed:bg-tray aria-pressed:text-tool-active aria-pressed:shadow-tray">
        {icon}
      </button>;
    })}
  </div>;
}
