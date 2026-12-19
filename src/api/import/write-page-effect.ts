import { resolvedEffect } from "../cels/slide-effect";
import type { Morph, SlideLink } from "../animation";
import { presentationNode } from "./insert-shape";
import { child, first, timingNamespace } from "./xml";

export function morphOption(pairs: Morph[]) {
  const units = new Set(pairs.map(pair => pair.unit));
  return units.has("character") ? "byChar" : units.has("word") ? "byWord" : "byObject";
}

export type PageEffect = { effect?: SlideLink["effect"]; morph?: ReturnType<typeof morphOption>; black?: boolean };

const compatibility = "http://schemas.openxmlformats.org/markup-compatibility/2006";
const morphNamespace = "http://schemas.microsoft.com/office/powerpoint/2015/09/main";

// The incoming effect shares its XML with the outgoing advance and slide sound.
// Replace only a standalone transition or a wrapper dedicated to its alternatives.
export function writePageEffect(root: Element, timing: PageEffect) {
  const existing = Array.from(root.children).find(node => node.localName === "transition" ||
    (node.localName === "AlternateContent" && first(node, "transition")));
  const prior = Array.from(root.getElementsByTagNameNS("*", "transition"));
  if (prior.length && !existing) return false;
  if (existing?.localName === "AlternateContent") {
    const branches = Array.from(existing.children);
    if (branches.length !== 2 || branches.some(b => b.children.length !== 1 || !child(b, "transition"))) return false;
  } else if (prior.length > 1) return false;
  const xml = root.ownerDocument;
  const alternate = xml.createElementNS(compatibility, "mc:AlternateContent");

  const prefix = timing.morph ? "p159" : "p14";
  alternate.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns:" + prefix, timing.morph ? morphNamespace : timingNamespace);
  for (const tag of ["Choice", "Fallback"]) {
    const branch = xml.createElementNS(compatibility, "mc:" + tag);
    alternate.append(branch);
    if (tag === "Choice") branch.setAttribute("Requires", prefix);
    const transition = xml.createElementNS(root.namespaceURI, "p:transition");
    branch.append(transition);
    const source = (tag === "Fallback" ? prior[1] : undefined) ?? prior[0];
    for (const key of ["advClick", "advTm"]) {
      const value = source?.getAttribute(key);
      if (value != null) transition.setAttribute(key, value);
    }
    if (tag === "Choice" && timing.morph) {
      const morph = xml.createElementNS(morphNamespace, "p159:morph");
      morph.setAttribute("option", timing.morph);
      transition.append(morph);
    } else if (timing.effect && !timing.morph && timing.effect.kind !== "fade") {
      // The native random element cannot carry variant-specific settings.
      const effect = timing.effect;
      const { kind, dir, orient, spokes } = effect.dir || effect.orient || effect.spokes
        ? resolvedEffect(effect) : effect;
      if (kind === "flash") {
        if (tag === "Choice") transition.append(xml.createElementNS(timingNamespace, "p14:flash"));
        else presentationNode(transition, "fade", {});
      } else presentationNode(transition, kind, {
        ...(kind === "cut" && timing.black && { thruBlk: 1 }),
        ...(dir && { dir }), ...(orient && { orient }), ...(spokes && { spokes }),
      });
    } else presentationNode(transition, "fade", timing.black ? { thruBlk: 1 } : {});
    for (const key of ["sndAc", "extLst"]) {
      const extra = child(source, key);
      if (extra) transition.append(extra.cloneNode(true));
    }
  }
  root.insertBefore(alternate, existing ?? child(root, "timing") ?? child(root, "extLst") ?? null);
  if (existing) root.removeChild(existing);
  return true;
}
