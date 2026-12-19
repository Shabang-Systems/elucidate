import { equivalent } from "../equivalent";
import { objectEffects } from "./object-effects";
import { zoomEffects } from "./zoom";
import type { Change } from "../animation";
import { groupBounds, type Member } from "../pivot";
import type { Box, Point, Reveal } from "../scene";

export const flightEdges: Readonly<Record<string, Point>> = {
  flyTop: {x:0,y:-1}, flyRight: {x:1,y:0}, flyBottom: {x:0,y:1}, flyLeft: {x:-1,y:0},
  flyTopRight: {x:1,y:-1}, flyBottomRight: {x:1,y:1}, flyBottomLeft: {x:-1,y:1}, flyTopLeft: {x:-1,y:-1},
};

export function flightOffset({ x, y }: Point, page: Box, box: Box) {
  return {
    x: x < 0 ? page.x - box.x - box.width : x > 0 ? page.x + page.width - box.x : 0,
    y: y < 0 ? page.y - box.y - box.height : y > 0 ? page.y + page.height - box.y : 0,
  };
}

export function revealMask(effect?: string) {
  if (!effect) return;
  if (effect === "blindsHorizontal" || effect === "blindsVertical") return "blinds";
  if (/^(dissolve|randomBars|strips|wheel[12348]$|wedge)/.test(effect)) return "pattern";
  if (/^(split|box|circle|diamond|checker|plus)/.test(effect)) return "shape";
  if (effect.startsWith("wipe")) return "wipe";
}

export type FlightLayer = Member & { id: string; groups?: string[]; reveal?: Reveal };

// Members can share an emphasis while moving independently, or travel
// together with different paint. Match each effect on its own clock.
export function effectGroups(items: FlightLayer[], changes: Record<string, Change>, track: "flight" | "emphasis" | "held") {
  const targets = new Map<string, Box & { id: string }>();
  const signatures = new Map<string, unknown>();
  if (track === "held") {
    for (const item of items) if (item.reveal) signatures.set(item.id, item.reveal);
  }
  for (const [id, patch] of Object.entries(changes)) {
    if (patch.unlinked) continue;
    const { hue, temporaryOpacity, blinks, ...clock } = patch.timing ?? {};
    if (track === "emphasis") {
      if (patch.emphasisTiming) signatures.set(id, patch.emphasisTiming);
      else if (hue !== undefined || temporaryOpacity !== undefined || blinks) signatures.set(id, patch.timing);
      continue;
    }
    const name = patch.show ? patch.appear : patch.disappear;
    const mask = patch.show !== undefined && !patch.paragraphs && revealMask(name);
    if (name && (mask || flightEdges[name] || zoomEffects[name] || objectEffects[name])) {
      signatures.set(id, [patch.show, name, clock]);
    }
  }
  if (!signatures.size) return targets;
  const groups = new Map<string, FlightLayer[]>();
  for (const item of items) {
    if (!item.groups?.length) continue;
    for (const id of item.groups) {
      const members = groups.get(id) ?? [];
      members.push(item);
      groups.set(id, members);
    }
  }
  for (const [id, members] of groups) {
    const first = members[0].id, signature = signatures.get(first);
    if (!signature || targets.has(first) || members.length < 2 ||
        members.some(member => !equivalent(signatures.get(member.id), signature))) continue;
    const box = { id, ...groupBounds(members)! };
    for (const item of members) targets.set(item.id, box);
  }
  return targets;
}
