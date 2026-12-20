import { interpolateRunMetrics } from "./run-metrics";
import { equivalent } from "../equivalent";
import { steppedRuns } from "./text-steps";
import { rotateHue } from "./hue";
import { solveWidgets } from "./solve";
import { activeOpacity, intervalSteps, linkProgress, linkTiming, partialAppearance, playbackDuration, textFadeProgress } from "./timing";
import { groupCenters } from "./group-motion";
import { motionOffset, motionProgress } from "./motion";
import { interpolateLine } from "./line";
import { changedFields, mergeFields, properties } from "./values";
import type { Scene } from "../scene";
import type { Cursor } from "./studio";

// Playback and temporary reveals need only the active slide. An entered
// group still needs the displayed pose of its enclosing slide.
export function slideTracks(deck: Scene, cursor: Cursor, positions?: Record<string, string>) {
  const { owner } = cursor;
  if (!deck.slides[owner]) return poseTracks(deck, cursor, positions);
  const slide = deck.slides[owner];
  const objectOrder = deck.objectOrder.filter(key => deck.objects[key].parent === owner);
  const objects = Object.fromEntries(objectOrder.map(id => [id, deck.objects[id]]));
  const base = { ...deck, order: [owner], slides: { [owner]: slide }, objectOrder, objects };
  return poseTracks(base, cursor, positions);
}

// Compile once for playback. An entered group edits the displayed parent pose.
// Other group tracks contribute local changes on their enclosing slide's clock.
export function poseTracks(base: Scene, cursor: Cursor, positions: Record<string, string> = {}) {
  const { owner, index } = cursor;
  const data = base.animation;
  const groups = new Map<string, { depth: number; ids: string[]; at: number; active: boolean }>();
  for (const id of base.objectOrder) {
    const { parent, groups: path } = base.objects[id];
    if (!parent || !path || !data) continue;
    let active = parent === owner;
    for (const [depth, group] of path.entries()) {
      active ||= group === owner;
      if (!data.sequences[group] && !data.transitions[group]) continue;
      if (!groups.has(group)) {
        const clock = active ? index : (data.sequences[parent] ?? []).findIndex(f => f.id === positions[parent]) + 1;
        const at = Math.min(clock, data.sequences[group]?.length ?? 0);
        groups.set(group, { depth, ids: [], at, active: active && at === index });
      }
      groups.get(group)!.ids.push(id);
    }
  }
  const slide = groups.has(owner) ? { owner: "", index: 0 } : cursor;
  const tracks = [...groups].sort((a,b) => a[1].depth - b[1].depth).map(([group, { ids, at, active }]) => {
    const objects = Object.fromEntries(ids.map(id => [id, base.objects[id]]));
    return { local: { ...base, order: [], objectOrder: ids, objects }, cursor: { owner: group, index: at }, active };
  });
  const duration = Math.max(0, ...intervalSteps(base, cursor).map(playbackDuration));
  return (progress = 1) => {
    const pose = sampleTrack(base, slide, progress, positions, duration);
    for (const track of tracks) {
      const editing = track.cursor.owner === owner;
      const local = editing ? { ...track.local,
        objects: Object.fromEntries(track.local.objectOrder.map(id => [id, pose.objects[id]])),
      } : track.local;
      const child = sampleTrack(local, track.cursor, track.active ? progress : 1, {}, duration);
      for (const id of child.objectOrder) {
        const initial = local.objects[id], value = child.objects[id], parent = pose.objects[id];
        if (initial === value) continue;
        if (editing) {
          pose.objects[id] = value;
          continue;
        }
        const delta = changedFields(properties(initial), properties(value));
        if (delta.x !== undefined) delta.x = parent.x + value.x - initial.x;
        if (delta.y !== undefined) delta.y = parent.y + value.y - initial.y;
        pose.objects[id] = { ...parent, ...mergeFields(parent, delta), ...(value.reveal && { reveal: value.reveal }) };
      }
    }
    // Frame slots are in slide coordinates. Carry a moved container's displacement
    // down the hierarchy once, after all independent tracks have been sampled.
    for (const id of base.objectOrder) {
      const item = pose.objects[id];
      if (!item.frame && !item.frameOffset) continue;
      const [dx, dy] = item.frameOffset ?? [0, 0];
      const frame = item.frame && pose.objects[item.frame];
      const origin = item.frame && base.objects[item.frame];
      const x = item.x + dx + (frame && origin ? frame.x - origin.x : 0);
      const y = item.y + dy + (frame && origin ? frame.y - origin.y : 0);
      if (x !== item.x || y !== item.y) pose.objects[id] = { ...item, x, y };
    }
    return pose;
  };
}

// The browser-only canvas has no Tauri solver. Mirror the cel deltas locally.
function sampleTrack(base: Scene, { owner, index }: Cursor, progress: number, positions: Record<string, string>, duration: number): Scene {
  const data = base.animation;
  if (!data) return base;
  const slides = { ...base.slides }, objects = { ...base.objects };
  const all = new Set([owner, ...base.order.filter(id => id !== owner)].flatMap(id => data.sequences[id]?.map(f => f.id) ?? []));
  const ids = [owner, ...(data.sequences[owner] ?? []).slice(0, index).map(f => f.id)];
  const target = ids[index];
  const scopes = ids.map((_, at) => ({ owner, at }));
  for (const slide of base.order) {
    if (slide === owner) continue;
    const frames = data.sequences[slide] ?? [];
    const at = frames.findIndex(f => f.id === positions[slide]) + 1;
    const keys = [slide, ...frames.slice(0, at).map(f => f.id)];
    ids.push(...keys);
    scopes.push(...keys.map((_, at) => ({ owner: slide, at })));
  }
  for (const [id, intro] of Object.entries(data.introduced)) {
    if (objects[id] && all.has(intro)) objects[id] = { ...objects[id], show: false };
  }
  for (const [at,key] of ids.entries()) {
    const t = data.transitions[key];
    for (const [id, intro] of Object.entries(data.introduced)) {
      if (intro === key && objects[id]) objects[id] = { ...objects[id], show: true };
    }
    if (!t) continue;
    const raw = key === target ? progress : 1;
    const span = key === target ? duration : playbackDuration(t);
    const centers = groupCenters(objects, t, raw, span);
    for (const [id, { timing: _timing, emphasisTiming, rotationTiming, motion, unlinked, appear: _a, disappear: _d, ...change }] of Object.entries(t.changes)) {
      // A cut starts immediately, but a disconnected pose waits for the whole cue.
      if (unlinked && raw < 1) continue;
      const waiting = _timing?.offset && raw < 1 && raw * span < _timing.offset;
      if (waiting && !rotationTiming && !emphasisTiming) continue;
      const timing = linkTiming(t, id);
      const p = motionProgress(motion, linkProgress(timing, raw, span));
      const effect = emphasisTiming ?? timing;
      const alpha = activeOpacity(effect, raw, span);
      if (alpha === undefined && !emphasisTiming && !rotationTiming && _timing?.autoReverse && !motion && p === 0) continue;
      if (slides[id]) slides[id] = { ...slides[id], ...mergeFields({ opacity: 1, ...slides[id] }, change, p) };
      if (!objects[id]) continue;
      const start = objects[id];
      const initial = properties(start);
      const item = objects[id] = { ...start, ...mergeFields(initial, change, p, _timing?.rgb, _timing?.textSteps) };
      if (!_timing?.rgb && item.style?.typography && p !== 0 && p !== 1) {
        const next = (change.style as typeof item.style | undefined)?.typography?.runs;
        if (next && _timing?.textSteps && p > 0 && p < 1) {
          const runs = steppedRuns(initial.style.typography?.runs ?? [], next, _timing.textSteps, p);
          item.style = { ...item.style, typography: { ...item.style.typography, runs } };
        } else if (next && !_timing?.textSteps && start.content.kind === "text") {
          const target = { ...initial, ...mergeFields(initial, change) };
          if (target.content.kind === "text" && target.content.text === start.content.text) {
            const runs = interpolateRunMetrics(initial.style, target.style, p);
            if (runs) item.style = { ...item.style, typography: { ...item.style.typography, runs } };
          }
        }
      }
      const phase = emphasisTiming ? linkProgress(emphasisTiming, raw, span) : p;
      if (effect?.hue && item.style && phase > 0) {
        const turn = effect.hue * phase;
        const { fill, stroke, typography } = item.style;
        item.style = { ...item.style, fill: rotateHue(fill, turn), stroke: rotateHue(stroke, turn) };
        if (typography?.runs) item.style.typography = { ...typography, runs: typography.runs.map(run =>
          ({ ...run, ...(run.fill && { fill: rotateHue(run.fill, turn) }),
            ...(run.stroke && { stroke: rotateHue(run.stroke, turn) }) })) };
      }
      if (alpha !== undefined) item.opacity = effect?.absoluteOpacity ? alpha : (start.opacity ?? 1) * alpha;
      if ((change.show !== undefined || change.paragraphs) && item.reveal) delete item.reveal;
      const fade = textFadeProgress(t.changes[id], p, initial.show);
      if (fade !== undefined && item.content.kind === "text") {
        const steps = _timing?.textSteps;
        const to = change.show === undefined && change.paragraphs;
        if (to) {
          // The next piece starts on the same word clock, even after a style cut.
          const prior = start.reveal?.rows;
          const from = steps?.fadeRange?.[0] && prior && equivalent(prior[1], to)
            ? prior[0] : initial.paragraphs ?? to.map(() => 1);
          item.paragraphs = mergeFields({ paragraphs:from }, { paragraphs:to }, fade).paragraphs;
          if (fade > 0 && fade < 1)
            item.reveal = { effect:"fade", progress:fade, exiting:false, textSteps:steps, rows:[from,to] };
        } else {
          item.show = fade > 0;
          if (fade > 0 && fade < 1)
            item.reveal = { effect:"fade", progress:fade, exiting:!change.show, textSteps:steps };
        }
      }
      const appearance = partialAppearance(t.changes[id], initial.show);
      if (appearance) {
        const visible = Math.max(0, Math.min(1, change.show ? p : 1 - p));
        item.show = visible > 0;
        if (item.show && visible < 1) {
          if (appearance === "fade") item.opacity = (item.opacity ?? 1) * visible;
          else item.reveal = { effect: appearance, progress: visible, exiting: !change.show };
        }
      }
      if (p !== 0 && p !== 1 && start.content.kind === "path" && start.content.tool === "line") {
        const end = { ...start, ...mergeFields(properties(start), change) };
        Object.assign(item, interpolateLine(start, end, p));
      }
      if ((rotationTiming || _timing?.spin) && change.rotation !== undefined) {
        const from = start.rotation ?? 0;
        const turn = rotationTiming ? linkProgress(rotationTiming, raw, span) : p;
        item.rotation = from + (change.rotation - from) * turn;
      }
      const center = centers.get(id);
      if (center) {
        item.x = center.x - item.width / 2;
        item.y = center.y - item.height / 2;
      }
      if (motion && !waiting) {
        item.x += motionOffset(motion, p, "x");
        item.y += motionOffset(motion, p, "y");
      }
    }
    // As in Rust, a consuming link wins over an explicit Show on its source.
    for (const m of t.morphs) {
      if (m.from === m.to) continue;
      if (objects[m.from] && !m.copy) objects[m.from] = { ...objects[m.from], show: false };
      if (objects[m.to] && t.changes[m.to]?.show !== false) objects[m.to] = { ...objects[m.to], show: true };
    }
    solveWidgets(data, scopes[at].owner, scopes[at].at, objects, raw);
  }
  return { ...base, objects, slides, alignment: undefined };
}

export function inheritVisibility(scene: Scene, visibilityGroups?: ReadonlySet<string>) {
  const pose = { ...scene, objects: { ...scene.objects } };
  for (const id of scene.objectOrder) {
    const item = pose.objects[id];
    if (!item.frame) continue;
    const frame = pose.objects[item.frame];
    if (!frame) continue;
    // An exported group entrance hides the group itself. Keep each child's
    // own visibility so a hidden sibling stays hidden when the group appears.
    const hidden = frame.show === false && !visibilityGroups?.has(item.frame);
    if (hidden || (frame.opacity ?? 1) !== 1) {
      pose.objects[id] = { ...item, show: item.show !== false && !hidden,
        opacity: (frame.opacity ?? 1) * (item.opacity ?? 1) };
    }
  }
  return pose;
}
