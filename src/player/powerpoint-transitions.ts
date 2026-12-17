import { imageMorphs } from "../api/cels/image-morphs";
import { playbackPose } from "./pose";
import { routeMarkers } from "../api/slide-route";
import type { Scene } from "../api/scene";
import type { SlideLink } from "../api/animation";
import { slideDuration, slideEffect } from "../api/cels/timing";
import { presentationNode } from "../api/import/insert-shape";
import { writeTiming } from "../api/import/write-timing";
import { child } from "../api/import/xml";

type PageTiming = { effect?: SlideLink["effect"]; advance?: Pick<SlideLink, "automatic" | "delay">; duration?: number; morph?: string; black?: boolean };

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

const compatibility = "http://schemas.openxmlformats.org/markup-compatibility/2006";
const morphNamespace = "http://schemas.microsoft.com/office/powerpoint/2015/09/main";
const timingNamespace = "http://schemas.microsoft.com/office/powerpoint/2010/main";

// Office selects the first supported branch. Older viewers still get a
// timed dissolve and the same advance trigger.
export function writeTransition(root: Element, timing: PageTiming) {
  if (timing.duration || timing.effect?.kind === "cut") {
    const xml = root.ownerDocument;
    const alternate = xml.createElementNS(compatibility, "mc:AlternateContent");
    root.insertBefore(alternate, child(root, "timing") ?? child(root, "extLst") ?? null);
    const prefix = timing.morph ? "p159" : "p14";
    alternate.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns:" + prefix, timing.morph ? morphNamespace : timingNamespace);
    for (const tag of ["Choice", "Fallback"]) {
      const branch = xml.createElementNS(compatibility, "mc:" + tag);
      alternate.append(branch);
      if (tag === "Choice") branch.setAttribute("Requires", prefix);
      const transition = xml.createElementNS(root.namespaceURI, "p:transition");
      branch.append(transition);
      if (tag === "Choice" && timing.morph) {
        const morph = xml.createElementNS(morphNamespace, "p159:morph");
        morph.setAttribute("option", timing.morph);
        transition.append(morph);
      } else if (timing.effect) {
        const { kind, dir, orient, spokes } = timing.effect;
        presentationNode(transition, kind, {
          ...(kind === "cut" && timing.black && { thruBlk: 1 }),
          ...(dir && { dir }), ...(orient && { orient }), ...(spokes && { spokes }),
        });
      } else presentationNode(transition, "fade", timing.black ? { thruBlk: 1 } : {});
    }
  }
  return writeTiming(root, { ...timing, effects: new Map() });
}
