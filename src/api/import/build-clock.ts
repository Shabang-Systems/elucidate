import { entrance, type Animation, type Keyframe, type Pose } from "../animation";
import { groupWaypoints } from "../cels/group-motion";
import { splitFade, splitMovement } from "../cels/split-movement";
import { playbackDuration } from "../cels/timing";
import type { Point, Scene } from "../scene";
import type { Layer } from "./deck";

// All sibling delays in a trigger are relative to the same click. Each
// automatic continuation consumes only the time since the previous split.
export class BuildClock {
  readonly departures = new Map<string, Point & Pose & { member?: Layer }>();
  private readonly arrivals = new Map<string, string>();
  private elapsed = 0;
  private style?: Keyframe;

  constructor(private data: Animation, private owner: string) {}

  advance(earliest: number, automatic: boolean, previous?: Keyframe) {
    this.style = undefined;
    this.arrivals.clear();
    const id = crypto.randomUUID();
    if (!previous) {
      this.departures.clear();
      this.elapsed = 0;
    } else {
      const step = this.data.transitions[previous.id];
      const boundary = (earliest - this.elapsed) / 1000 - previous.delay;
      const changes = { ...step.changes };
      const parts = new Map<string, NonNullable<ReturnType<typeof splitMovement>>>();
      const members: Scene["objects"] = {};
      for (const [key, {member, ...pose}] of this.departures) {
        if (member) members[key] = { ...member, ...pose, parent: this.owner };
      }
      const waypoints = groupWaypoints(members, step, boundary, playbackDuration(step));
      for (const [key, start] of this.departures) {
        const patch = changes[key];
        if (!patch?.timing) continue;
        const waypoint = waypoints.get(key);
        if (start.member && patch.rotation !== undefined && !waypoint) continue;
        const split = patch.show === undefined && patch.opacity === undefined && !patch.paragraphs
          ? splitMovement(start, patch, patch.timing, boundary, waypoint)
          : splitFade(start, patch, patch.timing, boundary);
        if (!split) continue;
        parts.set(key, split);
        changes[key] = split.first;
      }
      // A slide-only hold reserves time without changing the picture. Carry
      // its remaining duration across the same boundary as the moving objects.
      const hold = changes[this.owner]?.timing?.duration ?? 0;
      const divideHold = boundary > 0 && hold > boundary && Object.keys(changes[this.owner]).length === 1;
      if (divideHold) changes[this.owner] = { timing: { ease: "linear", duration: boundary } };
      // Leave all paths intact if another effect still holds this interval open.
      if ((parts.size || divideHold) && playbackDuration({ ...step, changes }) <= boundary + 1e-9) {
        step.changes = changes;
        const next = entrance(this.data, id).changes;
        if (divideHold) next[this.owner] = { timing: { ease: "linear", duration: hold-boundary } };
        for (const [key, split] of parts) {
          next[key] = split.second;
          const origin = this.departures.get(key)!;
          const { x, y, rotation, show, opacity } = split.first;
          if (show !== undefined) origin.show = show;
          if (opacity !== undefined) origin.opacity = opacity;
          if (split.first.paragraphs) origin.paragraphs = split.first.paragraphs;
          const waypoint = waypoints.get(key);
          if (typeof x === "number") origin.x = waypoint?.x ?? x;
          if (typeof y === "number") origin.y = waypoint?.y ?? y;
          if (rotation !== undefined) origin.rotation = rotation;
        }
      }
      this.elapsed += (previous.delay + playbackDuration(step)) * 1000;
      if (Math.abs(this.elapsed - earliest) < 1e-6) {
        for (const [target, patch] of Object.entries(step.changes)) {
          const clock = patch.timing;
          if (patch.motion && clock && !clock.autoReverse && !clock.cycles &&
              Math.abs((clock.offset ?? 0) + (clock.duration ?? 0) - boundary) < 1e-9)
            this.arrivals.set(target, previous.id);
        }
      }
    }
    const frame = {id, name:"", automatic, delay:Math.max(0, earliest - this.elapsed)/1000};
    (this.data.sequences[this.owner] ??= []).push(frame);
    entrance(this.data, id);
    return frame;
  }

  // Discrete marks settle at a path endpoint. Reusing that pose avoids an
  // extra refresh at the same position. A switch at departure precedes travel.
  styleKey(frame: Keyframe, targets: string[], moving: Set<string>) {
    if (targets.length && targets.every(id => this.arrivals.has(id))) return this.arrivals.get(targets[0])!;
    const { changes } = this.data.transitions[frame.id];
    if (!targets.some(id => moving.has(id) || changes[id]?.motion || changes[id]?.opacity !== undefined ||
        changes[id]?.paragraphs || changes[id]?.timing?.textSteps?.fadeRange || (changes[id]?.timing?.spin && changes[id].x !== undefined))) return frame.id;
    return this.cutKey(frame);
  }

  // Only the repeating channel resets. Preserve any simultaneous text switch.
  restart(frame: Keyframe, id: string, pose: { rotation: number } & Partial<Point> | { show: boolean } | { paragraphs: number[] }, shift?: Point) {
    // Move both ends of a continuing path by the orbital reset. The cut
    // belongs at the current center, even when the path finishes later.
    const path = this.data.transitions[frame.id].changes[id];
    const from = this.departures.get(id);
    if (shift && from && path?.motion && typeof path.x === "number" && typeof path.y === "number") {
      from.x += shift.x;
      from.y += shift.y;
      path.x += shift.x;
      path.y += shift.y;
      pose = { ...pose, x:from.x, y:from.y };
    }
    const reset = entrance(this.data, this.cutKey(frame)).changes;
    reset[id] = { ...reset[id], ...pose, timing: { ease: "cut", duration: 0 } };
  }

  private cutKey(frame: Keyframe) {
    if (!this.style) {
      const sequence = this.data.sequences[this.owner];
      this.style = { ...frame, id: crypto.randomUUID() };
      sequence.splice(sequence.length-1, 0, this.style);
      frame.automatic = true;
      frame.delay = 0;
      this.elapsed += this.style.delay * 1000;
    }
    return this.style.id;
  }
}
