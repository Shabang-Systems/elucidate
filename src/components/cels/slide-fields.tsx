import { slideEffects, type SlideEffect } from "../../api/animation";
import { NumberField } from "../ui/number-field";
import { resolvedEffect, setSlideEffect } from "../../api/cels/slide-effect";
import { slideEffect } from "../../api/cels/timing";
import { STRINGS } from "../../assets/strings.js";
import { Choice } from "./choice";
import { LinkTiming } from "./link-timing";
import { useCel } from "./use-cel";

const s = STRINGS.animation;
const { l, r, u, d, lu, ru, ld, rd, horz, vert } = s.directions;
const directions = {
  push: { l, r, u, d }, wipe: { l, r, u, d },
  cover: { l, r, u, d, lu, ru, ld, rd }, pull: { l, r, u, d, lu, ru, ld, rd },
  strips: { lu, ru, ld, rd }, split: { out: s.directions.out, in: s.directions.in },
  zoom: { out: s.directions.out, in: s.directions.in },
  blinds: { horz, vert }, checker: { horz, vert }, comb: { horz, vert }, randomBar: { horz, vert },
};

export function SlideFields({ id }: { id: string }) {
  const { data, transition, modify } = useCel(1, id);
  const route = data.slideLinks![id];
  const kind = slideEffect(route, transition);
  const effect = resolvedEffect(route.effect ?? {kind});
  const options = effect.kind in directions ? directions[effect.kind as keyof typeof directions] : undefined;
  const update = (patch: Partial<SlideEffect>) => modify((animation, step) => {
    const link = animation.slideLinks![id];
    if (!patch.kind) {
      link.effect = patch.variant ? { kind, variant: patch.variant } : { kind, ...link.effect, ...patch };
      return;
    }
    const effect: SlideEffect = { kind: patch.kind };
    if (patch.kind === "random") {
      const choices = ["wheel", "push", "diamond", "circle", "wipe", "blinds", "dissolve"] as const;
      effect.variant = choices[Math.floor(Math.random() * choices.length)];
    }
    setSlideEffect(link, step, effect);
  });
  return <>
    <Choice label={s.transition} value={kind} options={s.slideEffects} onChange={kind => update({ kind })} />
    {kind === "random" && <Choice label={s.variant} value={route.effect?.variant ?? "wheel"}
      options={Object.fromEntries(slideEffects.filter(k => k !== "random").map(k => [k, s.slideEffects[k]]))}
      onChange={variant => update({ variant })} />}
    {(kind === "fade" || kind === "cut") && <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" className="accent-tool-active" checked={!!route.throughBlack}
        onChange={e => modify((a, step) => setSlideEffect(a.slideLinks![id], step, { kind }, e.target.checked))} />
      {s.throughBlack}
    </label>}
    {kind === "morph" && <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" className="accent-tool-active" checked={!!route.stagedFade}
        onChange={e => modify(a => { a.slideLinks![id].stagedFade = e.target.checked; })} />
      {s.stagedFade}
    </label>}
    {options && <Choice label={s.direction} value={route.effect?.dir ?? Object.keys(options)[0]}
      options={options} onChange={dir => update({ dir })} />}
    {effect.kind === "split" && <Choice label={s.orientation} value={route.effect?.orient ?? "horz"}
      options={{ horz, vert }} onChange={orient => update({ orient })} />}
    {effect.kind === "wheel" && <label className="grid grid-cols-[4rem_1fr] items-center gap-2">
      <span className="text-control-muted">{s.spokes}</span>
      <NumberField label={s.spokes} min={1} max={64} wholeSteps value={effect.spokes || 4}
        onChange={(n, live) => { if (!live) update({ spokes: Math.round(n) }); }} />
    </label>}
    {(kind !== "cut" || route.throughBlack) && <LinkTiming id={route.to} routeId={id} />}
  </>;
}
