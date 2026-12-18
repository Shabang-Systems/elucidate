import type { Item } from "../components/scene";
import type { Build } from "./powerpoint-builds";

export const frameGroup = (id: string) => "frame:" + id;

// Parents precede descendants in the slide's paint order.
function visibleMembers(branch: Item[], shown: Set<string>, split: Set<string>) {
  const visible = new Set<string>();
  for (const { id, frame } of branch) {
    if (shown.has(id) && (!frame || !split.has(frame) || visible.has(frame))) visible.add(id);
  }
  return visible;
}

// Native groups cannot expose an independent child target. Only expand the
// branches where both an enclosing frame and a descendant have tracks.
export function frameBuilds(layers: Item[], builds: Build[], frames: Set<string>) {
  const targets = new Set(builds.flatMap(build => build.effects.map(effect => effect.target)));
  const split = new Set<string>();
  for (let i = layers.length - 1; i >= 0; i--) {
    const { id, frame } = layers[i];
    if (frame && targets.has(id)) {
      targets.add(frame);
      if (frames.has(frame)) split.add(frame);
    }
  }
  if (!split.size) return { tracks: builds, grouped: frames };
  const branch: Item[] = [];
  for (const layer of layers) {
    if (layer.frame && split.has(layer.frame)) split.add(layer.id);
    if (split.has(layer.id)) branch.push(layer);
  }
  const shown = new Set(branch.filter(item => item.show !== false).map(item => item.id));
  let before = visibleMembers(branch, shown, split);
  const result: Build[] = [];
  for (const build of builds) {
    const changes = new Map<string, Build["effects"][number]>();
    const effects = build.effects.filter(effect => {
      if (!split.has(effect.target) || effect.show === undefined || effect.paragraph !== undefined || effect.flash) return true;
      changes.set(effect.target, effect);
      if (effect.show) shown.add(effect.target);
      else shown.delete(effect.target);
      return false;
    });
    const after = visibleMembers(branch, shown, split);
    // The closest changed ancestor supplies timing unless the member has
    // its own change. Hidden siblings must not acquire an entrance.
    for (const { id, frame } of branch) {
      const effect = changes.get(id) ?? (frame && changes.get(frame));
      if (!effect) continue;
      changes.set(id, effect);
      if (before.has(id) === after.has(id)) continue;
      effects.push({ ...effect, target: id, group: undefined, show: after.has(id) });
    }
    if (!effects.length) return;
    result.push({ ...build, effects });
    before = after;
  }
  return { tracks: result, grouped: new Set([...frames].filter(id => !split.has(id))) };
}
