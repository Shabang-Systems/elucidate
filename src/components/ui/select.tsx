import { STRINGS } from "../../assets/strings.js";
import { useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Picker } from "./picker";

type Props<T extends string> = {
  label: string;
  mixed?: boolean;
  plainOption?: NoInfer<T>;
  value: T;
  options: T[];
  name: (option: T) => string;
  render: (option: T) => ReactNode;
  search?: { label: string; empty: string };
  onOpen?: () => void;
  onPreview: (option: T) => void;
  onCancel: () => void;
  onChange: (option: T) => void;
};

export function Select<T extends string>({ label, mixed, plainOption, value, options, name, render, search,
  onOpen, onPreview, onCancel, onChange }: Props<T>) {
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<T | null>(null);
  const items = query ? options.filter(key => name(key).toLowerCase().includes(query.trim().toLowerCase())) : options;
  const preview = (key: T | null) => {
    setActive(key);
    if (key === null) onCancel();
    else onPreview(key);
  };
  const choose = (key: T) => {
    list.current?.closest<HTMLElement>("[popover]")?.hidePopover();
    onChange(key);
  };

  return <Picker label={label} className="control flex w-full min-w-0 cursor-pointer items-center justify-between gap-2"
    trigger={<><span className="truncate">{mixed ? STRINGS.properties.mixed : name(value)}</span><ChevronDown size={13} /></>}
    onOpen={() => { setQuery(""); onOpen?.(); }} onClose={() => preview(null)}>
    <div onKeyDown={event => {
      if (!items.length || event.nativeEvent.isComposing) return;
      if (event.key === "Enter") {
        event.preventDefault();
        choose(active ?? (search ? items[0] : value));
      }
      if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      const index = active === null && search ? -1 : items.indexOf(active ?? value);
      const next = Math.max(0, Math.min(items.length - 1, index + (event.key === "ArrowUp" ? -1 : 1)));
      preview(items[next]);
      list.current?.children[next]?.scrollIntoView({ block: "nearest" });
    }}>
      {search && <label className="control mb-1 flex items-center gap-2">
        <Search size={14} />
        <input data-picker-focus="true" aria-label={search.label} placeholder={search.label} value={query}
          className="min-w-0 flex-1 outline-none"
          onChange={event => { setQuery(event.target.value); preview(null); }} />
      </label>}
      <div role="listbox" ref={list} tabIndex={-1} aria-label={label}
        onPointerLeave={() => preview(null)}
        className="max-h-72 overflow-y-auto overscroll-contain outline-none">
        {items.map(key => <button type="button" role="option" key={key} aria-selected={!mixed && key === value}
          aria-label={name(key)} data-active={key === active} title={name(key)} tabIndex={-1}
          data-picker-focus={!search && key === value}
          onPointerEnter={() => preview(key)} onClick={() => choose(key)}
          className="flex h-8 w-full cursor-pointer items-center gap-1.5 rounded px-1.5 text-left outline-none data-[active=true]:bg-tree-current">
          <Check size={13} className={key !== plainOption && !mixed && key === value ? "shrink-0 text-tool-active" : "invisible shrink-0"} />
          {render(key)}
        </button>)}
        {!items.length && search && <p className="p-2 text-control-muted">{search.empty}</p>}
      </div>
    </div>
  </Picker>;
}
