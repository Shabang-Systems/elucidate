import { Scaling } from "lucide-react";
import { Picker } from "../ui/picker";
import type { Cap, ObjectStyle } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";
import { PathStroke } from "../path-stroke";
import { Select } from "../ui/select";

const s = STRINGS.properties;
const options = Object.keys(s.caps) as Cap[];
const sizes = ["sm", "med", "lg"] as const;
type Ends = Pick<ObjectStyle, "startCap" | "endCap" | "startCapSize" | "endCapSize">;

export function CapFields({ paths, update, clearPreview }: {
  paths: Ends[];
  update: (patch: Ends, preview?: boolean) => void;
  clearPreview: () => void;
}) {
  return <section className="grid grid-cols-2 gap-2">
    {(["startCap", "endCap"] as const).map(end => {
      const value = paths[0][end] ?? "round";
      const key = end === "startCap" ? "startCapSize" : "endCapSize";
      const sized = value !== "flat" && value !== "round" && value !== "square";
      return <div key={end} className="grid min-w-0 gap-1">
        <div className="flex h-5 items-center justify-between property-label">
          {s[end]}
          {sized && <Picker label={s[key]} trigger={<Scaling size={14}/>} onClose={clearPreview}
            className="grid size-5 place-items-center rounded text-control-muted hover:text-scope-focus">
            <div className="grid grid-cols-3 gap-1" onPointerLeave={clearPreview}>
              {sizes.map(width => sizes.map(length => {
                const patch = { [key]: {width, length} };
                const label = [s.capWidths[width], s.capLengths[length]].join(" · ");
                const active = paths.every(p => p[key]?.width === width && p[key]?.length === length);
                return <button key={width + length} type="button" aria-label={label} title={label} aria-pressed={active}
                  className="grid h-9 place-items-center rounded border border-transparent aria-pressed:border-scope-focus hover:bg-control"
                  onPointerEnter={() => update(patch, true)}
                  onClick={event => {
                    event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
                    update(patch);
                  }}>
                  <svg aria-hidden width={60} height={28}>
                    <PathStroke d="M10 14H50" paint={{ stroke:"currentColor", strokeWidth:4, [end]:value, ...patch }} />
                  </svg>
                </button>;
              }))}
            </div>
          </Picker>}
        </div>
        <Select plainOption="flat" label={s[end]} options={options} value={value} name={cap => s.caps[cap]}
          mixed={paths.some(p => (p[end] ?? "round") !== value)}
          onPreview={cap => update({ [end]: cap }, true)} onCancel={clearPreview}
          onChange={cap => update({ [end]: cap })} render={cap => cap === "flat" ? s.caps.flat : <>
            <svg aria-hidden width={56} height={20}>
              <PathStroke d="M8 10H48" paint={{ stroke: "currentColor", strokeWidth: 2.5, [end]: cap, [key]: paths[0][key] }} />
            </svg>
            {s.caps[cap]}
          </>} />
      </div>;
    })}
  </section>;
}
