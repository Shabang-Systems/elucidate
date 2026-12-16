import { Diamond } from "../cels/diamond";
import type { Cap, ObjectStyle } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";
import { PathStroke } from "../path-stroke";
import { Select } from "../ui/select";

const s = STRINGS.properties;
const options = Object.keys(s.caps) as Cap[];
type Ends = Pick<ObjectStyle, "startCap" | "endCap">;

export function CapFields({ paths, update, clearPreview }: {
  paths: Ends[];
  update: (patch: Ends, preview?: boolean) => void;
  clearPreview: () => void;
}) {
  return <section className="grid grid-cols-2 gap-1.5">
    {(["startCap", "endCap"] as const).map(end => {
      const value = paths[0][end] ?? "round";
      return <div key={end} className="grid min-w-0 gap-1">
        <span className="flex items-center justify-between font-medium">{s[end]}<Diamond path={`style.${end}`} /></span>
        <Select plainOption="flat" label={s[end]} options={options} value={value} name={cap => s.caps[cap]}
          mixed={paths.some(p => (p[end] ?? "round") !== value)}
          onPreview={cap => update({ [end]: cap }, true)} onCancel={clearPreview}
          onChange={cap => update({ [end]: cap })} render={cap => cap === "flat" ? s.caps.flat : <>
            <svg aria-hidden width={56} height={20}>
              <PathStroke d="M8 10H48" paint={{ stroke: "currentColor", strokeWidth: 2.5, [end]: cap }} />
            </svg>
            {s.caps[cap]}
          </>} />
      </div>;
    })}
  </section>;
}
