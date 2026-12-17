import { equivalent } from "../api/import/equivalent";
import { scaledBox, scalePivot, type Growth, type Scalable } from "../api/cels/growth";
import type { Change } from "../api/animation";
import type { Point } from "../api/scene";

type Layer = Scalable & { id: string; groups?: string[] };

// Recognize a native scale only when every edited endpoint still agrees
// with that pivot. Never discard a manual move or an unrelated style edit.
export function growthTargets(bases: Map<string, Layer>, changes: Record<string, Change>, offsets: Map<string, Point>) {
  const result = new Map<string, { grow: Growth; group?: string }>();
  if (!Object.values(changes).some(c => c.stretch)) return result;
  const groups = new Map<string, Layer[]>();
  for (const layer of bases.values()) {
    for (const id of layer.groups ?? []) {
      const members = groups.get(id) ?? [];
      members.push(layer);
      groups.set(id, members);
    }
  }
  for (const [id, patch] of Object.entries(changes)) {
    const item = bases.get(id);
    if (!item || !patch.stretch || result.has(id)) continue;
    const [sx, sy] = item.stretch ?? [1,1];
    const grow: Growth = [patch.stretch[0]/sx, patch.stretch[1]/sy];
    for (const group of [...item.groups ?? [], undefined]) {
      const members = group ? groups.get(group)! : [item];
      const pivot = scalePivot(members);
      if (!members.every(member => {
        const delta = offsets.get(member.id);
        const box = scaledBox(member, pivot, grow);
        return !result.has(member.id) && equivalent(changes[member.id], {
          ...box, x: box.x + (delta?.x ?? 0), y: box.y + (delta?.y ?? 0), timing: patch.timing,
        });
      })) continue;
      for (const member of members) {
        result.set(member.id, { grow, group });
        if (!patch.timing?.autoReverse) bases.set(member.id, { ...member, ...scaledBox(member, pivot, grow) });
      }
      break;
    }
  }
  return result;
}
