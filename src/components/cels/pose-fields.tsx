import { useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { Property } from "./property";
import { useCel } from "./use-cel";
import { toggleParagraph } from "../../api/cels/author";

const s = STRINGS.animation;
export function PoseFields({ id }: { id: string }) {
  const item = useAppSelector(state => state.slides.objects[id]);
  const { change } = useCel();
  const content = item.content;
  const text = content.kind === "text";
  const lines = text ? content.text.split("\n") : [];
  const heading = <h2 className="flex items-center gap-1.5 font-semibold">
    {STRINGS.editor.text}
  </h2>;
  return <section className="grid gap-2" aria-label={s.properties}>
    <details>
      <summary className="cursor-pointer">{s.stretchContent}</summary>
      {[s.scaleX, s.scaleY].map((label, i) => <div key={label} className="mt-1 grid grid-cols-2 items-center gap-1">
        <span className="text-control-muted">{label}</span>
        <NumberField label={label} unit={STRINGS.properties.percent} min={0.01} max={10000}
          value={100 * (item.stretch?.[i] ?? 1)} onChange={(value, preview) => {
            if (preview) return;
            const stretch: [number, number] = [...(item.stretch ?? [1, 1])];
            stretch[i] = value / 100;
            change(id, { stretch });
          }} />
      </div>)}
    </details>
    {text && heading}
    {lines.length > 1 && <div className="grid max-h-28 gap-1 overflow-auto">{lines.map((line, i) =>
      <div key={i} className="grid grid-cols-[minmax(0,1fr)_5rem] gap-1">
      <button aria-label={s.paragraph + " " + (i + 1)} aria-pressed={item.paragraphs?.[i] !== 0}
        className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-left hover:bg-control"
        onClick={() => change(id, { paragraphs: toggleParagraph(item.paragraphs, lines.length, i) })}>
        <span className={`size-2 shrink-0 rounded-full border border-tool-active ${item.paragraphs?.[i] !== 0 ? "bg-tool-active" : ""}`} />
        <span className="truncate">{line || s.paragraph}</span></button>
      <NumberField label={s.paragraph + " " + (i+1) + " " + s.opacity} unit={STRINGS.properties.percent}
        min={0} max={100} value={(item.paragraphs?.[i] ?? 1)*100} onChange={(n, preview) => {
          if (!preview) change(id, { paragraphs: lines.map((_, j) => i === j ? n/100 : item.paragraphs?.[j] ?? 1) });
        }} />
      </div>)}</div>}
    {content.kind === "path" && <details>
      <summary className="cursor-pointer">{STRINGS.editor.anchor} · {content.nodes.length}</summary>
      <div className="grid max-h-44 grid-cols-2 gap-1 overflow-auto py-1">{content.nodes.map((node, i) =>
        ["", ...(node.handle ? ["handle."] : []), ...(node.incoming ? ["incoming."] : [])].flatMap(part =>
          [<span key={i+part} className="col-span-2 text-control-muted">{part ? STRINGS.editor.tangent : STRINGS.editor.anchor} {i+1}</span>,
            ...["x", "y"].map(axis => <Property key={i + part + axis} id={id} path={`content.nodes.${i}.${part}${axis}`} />)]))}</div>
    </details>}
  </section>;
}
