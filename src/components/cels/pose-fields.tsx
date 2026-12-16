import { useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { Property } from "./property";
import { useCel } from "./use-cel";
import { toggleParagraph } from "../../api/cels/author";
import { Diamond } from "./diamond";

const s = STRINGS.animation;
export function PoseFields({ id }: { id: string }) {
  const item = useAppSelector(state => state.slides.objects[id]);
  const { change, index } = useCel();
  const content = item.content;
  const text = content.kind === "text";
  const lines = text ? content.text.split("\n") : [];
  const heading = <h2 className="flex items-center gap-1.5 font-semibold">
    {STRINGS.editor.text}
    <Diamond path="content.text" />
  </h2>;
  return <section className="grid gap-2" aria-label={s.properties}>
    <div className="grid grid-cols-2 gap-1.5">
      {(item.frame ? ["rotation", "opacity"] : ["x","y","width","height","rotation","opacity"]).map(path =>
        <Property key={path} id={id} path={path} />)}
    </div>
    {!!index && !text && <AppearanceFields id={id} />}
    {text && heading}
    {lines.length > 1 && <div className="grid max-h-28 gap-1 overflow-auto">{lines.map((line, i) =>
      <button key={i} aria-label={s.paragraph + " " + (i + 1)} aria-pressed={item.paragraphs?.[i] !== 0}
        className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-left hover:bg-control"
        onClick={() => change(id, { paragraphs: toggleParagraph(item.paragraphs, lines.length, i) })}>
        <span className={`size-2 shrink-0 rounded-full border border-tool-active ${item.paragraphs?.[i] !== 0 ? "bg-tool-active" : ""}`} />
        <span className="truncate">{line || s.paragraph}</span></button>)}</div>}
    {content.kind === "path" && <details>
      <summary className="cursor-pointer">{STRINGS.editor.anchor} · {content.nodes.length}</summary>
      <div className="grid max-h-44 grid-cols-2 gap-1 overflow-auto py-1">{content.nodes.map((node, i) =>
        ["", ...(node.handle ? ["handle."] : []), ...(node.incoming ? ["incoming."] : [])].flatMap(part =>
          [<span key={i+part} className="col-span-2 text-control-muted">{part ? STRINGS.editor.tangent : STRINGS.editor.anchor} {i+1}</span>,
            ...["x", "y"].map(axis => <Property key={i + part + axis} id={id} path={`content.nodes.${i}.${part}${axis}`} />)]))}</div>
    </details>}
  </section>;
}

export function AppearanceFields({ id }: { id: string }) {
  const { transition, change } = useCel();
  const patch = transition?.changes[id];
  return <div className="grid grid-cols-2 gap-1.5">{(["appear","disappear"] as const).map(effect =>
      <label key={effect} className="grid gap-1 text-control-muted">{s[effect]}
        <select className="control text-ink" value={patch?.[effect] ?? "fade"} onChange={e => change(id, { [effect]: e.target.value })}>
          {Object.entries(s.effects).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select>
      </label>)}</div>;
}
