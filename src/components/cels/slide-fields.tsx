import { slideEffects, type SlideEffect } from "../../api/animation";
import { linkTiming, setLinkTiming, slideEffect } from "../../api/cels/timing";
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
  const options = kind in directions ? directions[kind as keyof typeof directions] : undefined;
  const update = (patch: Partial<SlideEffect>) => modify((animation, step) => {
    const link = animation.slideLinks![id];
    if (!patch.kind) {
      link.effect = { kind, ...link.effect, ...patch };
      return;
    }
    link.effect = { kind: patch.kind };
    delete link.throughBlack;
    delete link.stagedFade;
    const clock = linkTiming(step, link.to);
    if (patch.kind === "random") {
      const choices = ["wheel", "push", "diamond", "circle", "wipe", "blinds", "dissolve"] as const;
      link.effect.variant = choices[Math.floor(Math.random() * choices.length)];
    }
    if (patch.kind === "cut") setLinkTiming(step, link.to, { ease: "cut", duration: 0 }, link.to);
    else if (clock.ease === "cut") setLinkTiming(step, link.to, { ease: "ease", duration: .6 }, link.to);
  });
  return <>
    <Choice label={s.transition} value={kind} options={s.slideEffects} onChange={kind => update({ kind })} />
    {kind === "random" && <Choice label={s.variant} value={route.effect?.variant ?? "wheel"}
      options={Object.fromEntries(slideEffects.filter(k => k !== "random").map(k => [k, s.slideEffects[k]]))}
      onChange={variant => update({ variant })} />}
    {(kind === "fade" || kind === "cut") && <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" className="accent-tool-active" checked={!!route.throughBlack}
        onChange={e => modify((a, step) => {
          const link = a.slideLinks![id];
          link.throughBlack = e.target.checked;
          link.effect = { kind };
          if (kind === "cut") setLinkTiming(step, link.to, link.throughBlack
            ? { ease: "linear", duration: .6 } : { ease: "cut", duration: 0 }, link.to);
        })} />
      {s.throughBlack}
    </label>}
    {kind === "morph" && <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" className="accent-tool-active" checked={!!route.stagedFade}
        onChange={e => modify(a => { a.slideLinks![id].stagedFade = e.target.checked; })} />
      {s.stagedFade}
    </label>}
    {options && <Choice label={s.direction} value={route.effect?.dir ?? Object.keys(options)[0]}
      options={options} onChange={dir => update({ dir })} />}
    {kind === "split" && <Choice label={s.orientation} value={route.effect?.orient ?? "horz"}
      options={{ horz, vert }} onChange={orient => update({ orient })} />}
    {kind === "wheel" && <Choice label={s.spokes} value={String(route.effect?.spokes ?? 4)}
      options={{ 1:"1", 2:"2", 3:"3", 4:"4", 8:"8" }} onChange={n => update({ spokes: Number(n) })} />}
    {(kind !== "cut" || route.throughBlack) && <LinkTiming id={route.to} routeId={id} />}
  </>;
}
