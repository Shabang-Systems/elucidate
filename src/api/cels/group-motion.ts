import { equivalent } from "../equivalent";
import { motionOffset, motionProgress } from "./motion";
import { linkProgress, linkTiming } from "./timing";
import type { Transition } from "../animation";
import { rotationPivot, type Member } from "../pivot";
import { shortestTurn } from "../morph/contour";
import type { Box, Point, Scene } from "../scene";

function center(item: Box) {
  return { x: item.x + item.width / 2, y: item.y + item.height / 2 };
}

function rotate(item: Box, pivot: Point, degrees: number, sx = 1, sy = 1, resizeLast = false) {
  const angle = degrees * Math.PI / 180;
  const p = center(item);
  const x = (p.x - pivot.x) * (resizeLast ? 1 : sx);
  const y = (p.y - pivot.y) * (resizeLast ? 1 : sy);
  return {
    x: pivot.x + (resizeLast ? sx : 1) * (x * Math.cos(angle) - y * Math.sin(angle)),
    y: pivot.y + (resizeLast ? sy : 1) * (x * Math.sin(angle) + y * Math.cos(angle)),
  };
}

// Store ordinary member endpoints. Playback can then recover the shared
// arc, and editing a member still works without a separate group track.
export function spinPoses(items: (Member & { id: string })[], turn: number) {
  const pivot = rotationPivot([...items].sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return items.map(item => {
    const p = rotate(item, pivot, turn);
    return { x: p.x - item.width/2, y: p.y - item.height/2, rotation: (item.rotation ?? 0) + turn };
  });
}

export type GroupWaypoint = Point & { travel: Point; remaining?: Point };

// Both a timeline split and a timed formatting change need the same member
// positions. Group centers include linear travel, but not the path's bend.
export function groupWaypoints(start: Scene["objects"], step: Transition, seconds: number, span: number) {
  const positions = new Map<string, GroupWaypoint>();
  if (!(seconds > 0 && seconds < span)) return positions;
  const raw = seconds / span;
  for (const [id, center] of groupCenters(start, step, raw, span)) {
    const { motion } = step.changes[id];
    const timing = linkTiming(step, id);
    const t = motionProgress(motion, linkProgress(timing, raw, span));
    const dx = motion ? motionOffset(motion, t, "x") : 0;
    const dy = motion ? motionOffset(motion, t, "y") : 0;
    const travel = center.travel;
    // A completed return still needs its outward endpoint on the first link.
    const remaining = motion && t !== 1 && (timing.offset ?? 0) + (timing.duration ?? .6) <= seconds + 1e-9
      ? { x: travel.x * (1-t) - dx, y: travel.y * (1-t) - dy } : undefined;
    positions.set(id, {
      travel, remaining,
      x: center.x - start[id].width/2 + dx,
      y: center.y - start[id].height/2 + dy,
    });
  }
  return positions;
}

// Match Rust's shared turn only when every member reaches its authored end pose.
export function groupCenters(start: Scene["objects"], step: Transition, raw: number, span: number) {
  const result = new Map<string, Point & { travel: Point }>();
  if (raw === 0 || !Object.values(step.changes).some(c => c.rotation !== undefined &&
      (raw !== 1 || !Number.isInteger(c.timing?.cycles ?? 1) || !Number.isInteger(c.rotationTiming?.cycles ?? 1) ||
        (c.rotationTiming && (c.rotationTiming.autoReverse || c.timing?.autoReverse))))) return result;
  const groups = new Map<string, string[]>();
  for (const [id, item] of Object.entries(start)) {
    for (const group of item.groups ?? []) {
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group)!.push(id);
    }
  }
  for (const ids of groups.values()) {
    if (ids.length < 2 || result.has(ids[0])) continue;
    const members = ids.sort().map(id => {
      const from = start[id], change = step.changes[id];
      const to = { ...from, ...change };
      const angle = from.rotation ?? 0;
      const turn = change?.rotationTiming || change?.timing?.spin ? (to.rotation ?? 0) - angle : shortestTurn(angle, to.rotation ?? 0);
      return { id, from, to, turn, change };
    });
    const { from, to, turn, change } = members[0];
    if (Math.abs(turn) < 1e-8) continue;
    const sx = to.width / from.width, sy = to.height / from.height;
    if (!members.every(m => !m.change?.unlinked && m.from.parent === from.parent &&
        equivalent(change?.motion, m.change?.motion) && Math.abs(m.turn - turn) < 1e-5 &&
        Math.abs(m.from.width * sx - m.to.width) < 1e-5 &&
        Math.abs(m.from.height * sy - m.to.height) < 1e-5)) continue;

    // Independent axis scales do not commute with rotation. Recover the
    // authored order only if every center agrees on the same translation.
    const pivot = rotationPivot(ids.map(id => start[id]));
    const translation = (resizeLast: boolean) => {
      const target = rotate(from, pivot, turn, sx, sy, resizeLast);
      const dx = center(to).x - target.x, dy = center(to).y - target.y;
      for (const m of members) {
        const p = rotate(m.from, pivot, turn, sx, sy, resizeLast), end = center(m.to);
        if (Math.hypot(p.x + dx - end.x, p.y + dy - end.y) >= 1e-5) return;
      }
      return { dx, dy, resizeLast };
    };
    const move = translation(false) ?? (sx !== sy ? translation(true) : undefined);
    if (!move) continue;
    const { dx, dy, resizeLast } = move;
    const travel = { x: dx, y: dy };
    for (const member of members) {
      const t = motionProgress(member.change?.motion, linkProgress(linkTiming(step, member.id), raw, span));
      const rotation = member.change?.rotationTiming;
      const angleProgress = rotation ? linkProgress(rotation, raw, span) : t;
      const p = rotate(member.from, pivot, turn * angleProgress, 1 + (sx - 1) * t, 1 + (sy - 1) * t, resizeLast);
      result.set(member.id, { travel, x: p.x + dx * t, y: p.y + dy * t });
    }
  }
  return result;
}
