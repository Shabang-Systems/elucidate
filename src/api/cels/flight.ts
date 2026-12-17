import { objectEffects } from "./object-effects";
import { zoomEffects } from "./zoom";
import type { Change } from "../animation";
import { groupBounds, type Member } from "../pivot";
import type { Box } from "../scene";

// PowerPoint combines independent edge bits for diagonal flights.
export const flightEdges: Readonly<Record<string, number>> = {
  flyTop: 1, flyRight: 2, flyBottom: 4, flyLeft: 8,
  flyTopRight: 3, flyBottomRight: 6, flyBottomLeft: 12, flyTopLeft: 9,
};

export function flightOffset(edge: number, page: Box, box: Box) {
  return {
    x: edge & 8 ? page.x - box.x - box.width : edge & 2 ? page.x + page.width - box.x : 0,
    y: edge & 1 ? page.y - box.y - box.height : edge & 4 ? page.y + page.height - box.y : 0,
  };
}

export type FlightLayer = Member & { id: string; groups?: string[] };

// A group leaving together travels as one rigid body. Keep independent
// targets when a member has different timing or belongs to another build.
export function flightGroups(items: FlightLayer[], changes: Record<string, Change>) {
  const targets = new Map<string, Box & { id: string }>();
  const signatures = new Map<string, string>();
  for (const [id, patch] of Object.entries(changes)) {
    const name = patch.show ? patch.appear : patch.disappear;
    if (patch.timing?.temporaryOpacity !== undefined || patch.timing?.hue !== undefined) signatures.set(id, JSON.stringify(["paint", patch.timing]));
    else if (name && (flightEdges[name] || zoomEffects[name] || objectEffects[name])) signatures.set(id, JSON.stringify([patch.show, name, patch.timing]));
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
        members.some(member => signatures.get(member.id) !== signature)) continue;
    const box = { id, ...groupBounds(members)! };
    for (const item of members) targets.set(item.id, box);
  }
  return targets;
}
