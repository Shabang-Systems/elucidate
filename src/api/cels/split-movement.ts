import type { Change, Pose, Timing } from "../animation";
import type { Point } from "../scene";
import type { GroupWaypoint } from "./group-motion";
import { splitTravel } from "./split-travel";
import { eased, isTextFade } from "./timing";

function splitRamp(timing: Timing, elapsed: number) {
  const duration = timing.duration ?? .6;
  if (elapsed <= 0 || elapsed >= duration - 1e-9) return;
  const cut = elapsed / duration;
  const before = { ...timing, duration: elapsed };
  const after = { ...timing, duration: duration - elapsed };
  delete after.offset;
  // A cut at cruising speed leaves two whole ramps. Inside a ramp,
  // keep each piece on its exact interval of the original profile.
  if (timing.ease === "smooth") {
    const [a, b] = timing.ramp ?? [.5, .5];
    if (!timing.rampRange && cut >= a && cut <= 1-b) {
      before.ramp = [a/cut, 0];
      after.ramp = [0, Math.min(1, b/(1-cut))];
    } else {
      const [lo, hi] = timing.rampRange ?? [0, 1];
      const at = lo + (hi-lo) * cut;
      if (!(lo < at && at < hi)) return;
      before.rampRange = [lo, at];
      after.rampRange = [at, hi];
    }
  } else if (timing.ease !== "linear") return;
  const progress = eased(timing, cut);
  const steps = timing.textSteps;
  if (steps) {
    const [lo, hi] = steps.fadeRange ?? [0, 1];
    const at = lo + (hi-lo) * progress;
    if (!(lo < at && at < hi)) return;
    before.textSteps = { ...steps, fadeRange:[lo,at] };
    after.textSteps = { ...steps, fadeRange:[at,hi] };
  }
  return { before, after, progress };
}

// A sampled pose supplies the ink at the cut. During import the two
// endpoint colors are resolved later, once all formatting is known.
export function splitInk(change: Change, timing: Timing, seconds: number, sample?: Change) {
  if (!timing.rgb || timing.cycles || timing.autoReverse ||
      (change.appear !== "fade" && change.disappear !== "fade") ||
      Object.keys(change).some(k => !["style", "appear", "disappear", "timing"].includes(k))) return;
  const parts = splitRamp(timing, seconds - (timing.offset ?? 0));
  if (!parts) return;
  const first = { ...(sample ?? change), ...(change.appear && { appear:change.appear }),
    ...(change.disappear && { disappear:change.disappear }), timing:parts.before };
  return { first, second:{ ...change, timing:parts.after }, progress:parts.progress };
}

// Fade to the visible alpha at the boundary. Only the part touching the
// hidden endpoint changes visibility. Keep the resting opacity for later reveals.
export function splitFade(start: Pose, change: Change, timing: Timing, seconds: number):
  { first: Change; second: Change } | undefined {
  if (Object.keys(change).some(k => !["show","paragraphs","opacity","appear","disappear","timing"].includes(k)) ||
      Object.keys(timing).some(k => !["ease","duration","offset","ramp","rampRange","textSteps"].includes(k))) return;
  const parts = splitRamp(timing, seconds - (timing.offset ?? 0));
  if (!parts) return;
  const steps = timing.textSteps;
  if (change.paragraphs) {
    if (!isTextFade(change) || change.show !== undefined || change.opacity !== undefined) return;
    if (!steps) {
      const paragraphs = change.paragraphs.map((to, i) => {
        const from = start.paragraphs?.[i] ?? 1;
        return from + (to-from) * parts.progress;
      });
      return { first:{ ...change, paragraphs, timing:parts.before }, second:{ ...change, timing:parts.after } };
    }
  }
  if (steps) {
    // Keep one clock for every word or letter. A whole-box opacity cannot
    // represent the different amounts of ink visible at the cut.
    if (!isTextFade(change) || change.opacity !== undefined ||
        (!steps.fadeRange && (start.show !== false) === change.show)) return;
    return { first:{ ...change, timing:parts.before }, second:{ ...change, timing:parts.after } };
  }
  const enter = start.show === false && change.show === true;
  const exit = start.show !== false && change.show === false;
  if ((!enter && !exit && (start.show === false || change.opacity === undefined)) ||
      (enter && change.appear && change.appear !== "fade") ||
      (exit && change.disappear && change.disappear !== "fade")) return;
  const opacity = change.opacity ?? start.opacity ?? 1;
  const a = enter ? 0 : start.opacity ?? 1, b = exit ? 0 : opacity;
  return {
    first: { ...(enter && {show:true, appear:"fade"}), opacity:a + (b-a)*parts.progress, timing:parts.before },
    second: { ...(exit && {show:false, disappear:"fade"}), opacity, timing:parts.after },
  };
}

function withTurn(patch: Change, rotation: number, clock: Timing): Change {
  return patch.timing ? { ...patch, rotation, rotationTiming: clock } : { rotation, timing: clock };
}

// A turn can have a different start and finish from the object's path.
// Divide both clocks together, retaining signed turns beyond 360 degrees.
export function splitMovement(start: Point & { rotation?: number }, change: Change, timing: Timing, seconds: number, waypoint?: GroupWaypoint):
  { first: Change; second: Change } | undefined {
  const { rotation, rotationTiming, ...path } = change;
  if (rotation === undefined) return splitTravel(start, change, timing, seconds);
  const spin = rotationTiming ?? timing;
  if (start.rotation === undefined || !spin.spin || spin.cycles || spin.autoReverse ||
      Object.keys(spin).some(k => !["spin","ease","duration","offset","ramp","rampRange"].includes(k))) return;
  const orbit = waypoint && typeof path.x === "number" && typeof path.y === "number" ? { x:path.x, y:path.y } : undefined;
  let first: Change = {}, second: Change = {};
  if (rotationTiming) {
    const offset = timing.offset ?? 0;
    if (timing.ease === "cut" && offset <= seconds && Object.keys(path).every(k => k === "timing" || k === "style"))
      first = path;
    else if (!path.motion || Object.keys(path).some(k => !["motion","timing","x","y"].includes(k))) return;
    else if (offset >= seconds) second = { ...path, timing: { ...timing, offset: offset - seconds } };
    else if (offset + (timing.duration ?? .6) <= seconds + 1e-9) first = path;
    else {
      // Split the center path once per member. Including the orbital chord in
      // the sampled speed table would give the members different clocks.
      const parts = orbit && waypoint
        ? splitTravel({x:0,y:0}, { ...path, ...waypoint.travel }, timing, seconds)
        : splitTravel(start, path, timing, seconds);
      if (!parts) return;
      if (orbit && waypoint) {
        // A reversing or partial path settles short of its full displacement.
        orbit.x += parts.second.x - waypoint.travel.x;
        orbit.y += parts.second.y - waypoint.travel.y;
      }
      ({ first, second } = parts);
    }
  } else if (Object.keys(path).some(k => k !== "timing" && !(orbit && (k === "x" || k === "y")))) return;

  const duration = spin.duration ?? .6;
  const elapsed = seconds - (spin.offset ?? 0);
  if (elapsed <= 0) second = withTurn(second, rotation, { ...spin, offset: -elapsed });
  else if (duration <= elapsed + 1e-9) first = withTurn(first, rotation, spin);
  else {
    const parts = splitRamp(spin, elapsed);
    if (!parts) return;
    const { before, after, progress } = parts;
    first = withTurn(first, start.rotation + (rotation - start.rotation) * progress, before);
    second = withTurn(second, rotation, after);
  }
  if (!first.timing || !second.timing) return;
  // An orbit follows the shared arc. Keep the sampled position at the cut
  // and the original endpoint, even if one section has finished spinning.
  if (orbit && waypoint) {
    const {x, y} = waypoint.remaining ?? {x:0,y:0};
    first.x = waypoint.x + x;
    first.y = waypoint.y + y;
    second.x = orbit.x - x;
    second.y = orbit.y - y;
  }
  return { first, second };
}
