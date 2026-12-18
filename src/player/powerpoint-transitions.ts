import { imageMorphs } from "../api/cels/image-morphs";
import { playbackPose } from "./pose";
import { routeMarkers } from "../api/slide-route";
import type { Scene } from "../api/scene";
import type { SlideLink } from "../api/animation";
import { slideDuration, slideEffect } from "../api/cels/timing";
import { writePageEffect, type PageEffect } from "../api/import/write-page-effect";
import { writeTiming } from "../api/import/write-timing";

type PageTiming = PageEffect & { advance?: Pick<SlideLink, "automatic" | "delay">; duration?: number };

// A split build occupies its own physical page. Advance from the last
// build of the outgoing slide and transition into the first of the next.
export function presentationTimings(deck: Scene, split: boolean) {
  const pages = new Map<number, PageTiming>();
  const names = new Map<string, string>();
  const imageSlides = new Set(Object.values(deck.objects).filter(layer => layer.content.kind === "image").map(layer => layer.parent));
  const routes = new Map(Object.entries(deck.animation?.slideLinks ?? {}).map(([key, route]) =>
    [route.from + "/" + route.to, { key, route }]));
  const { ends } = routeMarkers(deck.order, deck.animation);
  let page = 0;
  for (const [i, id] of deck.order.entries()) {
    page += 1 + (split ? deck.animation?.sequences[id]?.length ?? 0 : 0);
    const delay = deck.animation?.endDelays?.[id];
    if (i === deck.order.length - 1 && delay !== undefined) {
      pages.set(page, { ...pages.get(page), advance: { automatic: true, delay } });
    }
    const link = routes.get(id + "/" + deck.order[i + 1]);
    if (!link || ends.includes(id)) continue;
    const { key, route } = link;
    if (route.automatic) pages.set(page, { ...pages.get(page), advance: route });
    const step = deck.animation?.transitions[key];
    const duration = slideDuration(route, step);
    if (!step || (!duration && route.effect?.kind !== "cut")) continue;
    const timing: PageTiming = { duration, black: route.throughBlack };
    if (slideEffect(route, step) === "morph") {
      const units = new Set(step.morphs.map(m => m.unit));
      timing.morph = units.has("character") ? "byChar" : units.has("word") ? "byWord" : "byObject";
      const pairs = [...step.morphs];
      if (imageSlides.has(id) && imageSlides.has(route.to)) {
        const index = deck.animation?.sequences[id]?.length ?? 0;
        const before = playbackPose(deck, { owner: id, index }, id)();
        const after = playbackPose(deck, { owner: route.to, index: 0 }, route.to)();
        pairs.push(...imageMorphs(step, before, after));
      }
      for (const pair of pairs) {
        const name = names.get(pair.from) ?? "!!" + pair.from;
        names.set(pair.from, name);
        names.set(pair.to, name);
      }
    } else if (route.effect?.kind !== "fade") timing.effect = route.effect;
    pages.set(page + 1, timing);
  }
  return { pages, names };
}

export function writeTransition(root: Element, timing: PageTiming) {
  if ((timing.duration || timing.effect?.kind === "cut") && !writePageEffect(root, timing)) return false;
  return writeTiming(root, { ...timing, effects: new Map() });
}
