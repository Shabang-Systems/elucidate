import type { Change, Timing } from "../animation";
import type { Point } from "../scene";
import { splitTravel } from "./split-travel";
import { eased } from "./timing";

function withTurn(patch: Change, rotation: number, clock: Timing): Change {
  return patch.timing ? { ...patch, rotation, rotationTiming: clock } : { rotation, timing: clock };
}

// A turn can have a different start and finish from the object's path.
// Divide both clocks together, retaining signed turns beyond 360 degrees.
export function splitMovement(start: Point & { rotation?: number }, change: Change, timing: Timing, seconds: number):
  { first: Change; second: Change } | undefined {
  const { rotation, rotationTiming, ...path } = change;
  if (rotation === undefined) return splitTravel(start, change, timing, seconds);
  const spin = rotationTiming ?? timing;
  if (start.rotation === undefined || !spin.spin || spin.cycles || spin.autoReverse ||
      Object.keys(spin).some(k => !["spin","ease","duration","offset","ramp"].includes(k))) return;
  let first: Change = {}, second: Change = {};
  if (rotationTiming) {
    const offset = timing.offset ?? 0;
    if (timing.ease === "cut" && offset <= seconds && Object.keys(path).every(k => k === "timing" || k === "style"))
      first = path;
    else if (!path.motion || Object.keys(path).some(k => !["motion","timing","x","y"].includes(k))) return;
    else if (offset >= seconds) second = { ...path, timing: { ...timing, offset: offset - seconds } };
    else if (offset + (timing.duration ?? .6) <= seconds + 1e-9) first = path;
    else {
      const parts = splitTravel(start, path, timing, seconds);
      if (!parts) return;
      ({ first, second } = parts);
    }
  } else if (Object.keys(path).some(k => k !== "timing")) return;

  const duration = spin.duration ?? .6;
  const elapsed = seconds - (spin.offset ?? 0);
  if (elapsed <= 0) second = withTurn(second, rotation, { ...spin, offset: -elapsed });
  else if (duration <= elapsed + 1e-9) first = withTurn(first, rotation, spin);
  else {
    const cut = elapsed / duration;
    const before = { ...spin, duration: elapsed };
    const after = { ...spin, duration: duration - elapsed };
    delete after.offset;
    // Only a cut in the constant-speed interval leaves two complete ramps.
    if (spin.ease === "smooth") {
      const [a, b] = spin.ramp ?? [.5, .5];
      if (cut < a - 1e-12 || cut > 1-b + 1e-12) return;
      before.ramp = [Math.min(1, a/cut), 0];
      after.ramp = [0, Math.min(1, b/(1-cut))];
    } else if (spin.ease !== "linear") return;
    first = withTurn(first, start.rotation + (rotation - start.rotation) * eased(spin, cut), before);
    second = withTurn(second, rotation, after);
  }
  if (first.timing && second.timing) return { first, second };
}
