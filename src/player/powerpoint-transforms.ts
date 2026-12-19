import { equivalent } from "../api/equivalent";
import { linkProgress } from "../api/cels/timing";
import { spinPoses } from "../api/cels/group-motion";
import { scaledBox, scalePivot, type Growth, type Scalable } from "../api/cels/growth";
import type { Change } from "../api/animation";
import type { Point } from "../api/scene";

type Layer = Scalable & { id: string; groups?: string[] };

// Recognize a native transform only when every edited endpoint still agrees
// with that pivot. Never discard a manual move or an unrelated style edit.
export function transformTargets(bases: Map<string, Layer>, changes: Record<string, Change>, offsets: Map<string, Point>) {
  const result = new Map<string, { grow: Growth; group?: string } | { spin: number; group: string }>();
  if (!Object.values(changes).some(c => c.stretch || c.timing?.spin)) return result;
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
    if (!item || result.has(id)) continue;
    const turn = patch.timing?.spin && patch.rotation !== undefined && patch.x !== undefined
      ? patch.rotation - (item.rotation ?? 0) : undefined;
    const [sx, sy] = item.stretch ?? [1,1];
    const grow: Growth | undefined = patch.stretch && [patch.stretch[0]/sx, patch.stretch[1]/sy];
    if (!grow && turn === undefined) continue;
    for (const group of [...item.groups ?? [], undefined]) {
      const members = group ? groups.get(group)! : [item];
      let transform, effect;
      if (grow) {
        const pivot = scalePivot(members);
        transform = (progress: number) => members.map(member => scaledBox(member, pivot, grow, progress));
        effect = { grow, group };
      } else if (turn !== undefined && group) {
        transform = (progress: number) => spinPoses(members, turn * progress);
        effect = { spin: Math.round(turn * 60000), group };
      } else continue;
      const poses = transform(1);
      if (!members.every((member, i) => {
        const delta = offsets.get(member.id), pose = poses[i];
        return !result.has(member.id) && equivalent(changes[member.id], {
          ...pose, x: pose.x + (delta?.x ?? 0), y: pose.y + (delta?.y ?? 0), timing: patch.timing,
        });
      })) continue;
      const rest = linkProgress(patch.timing, 1, 1);
      const settled = rest === 1 || !rest ? poses : transform(rest);
      for (const [i, member] of members.entries()) {
        result.set(member.id, effect);
        if (rest) bases.set(member.id, { ...member, ...settled[i] });
      }
      break;
    }
  }
  return result;
}
