import { previewScene } from "../api/cels/preview";
import { intervalSteps, playbackDuration } from "../api/cels/timing";
import { changedFields, mergeFields } from "../api/cels/values";
import type { Scene } from "../api/scene";
import type { Cursor } from "../api/cels/studio";
import { slidePose } from "../components/cels/slide-transition";

// Keep the cost per animation tick proportional to the active artwork. A
// group runs on the slide clock, with its own changes relative to its origin.
export function playbackPose(deck: Scene, cursor: Cursor, destination: string) {
  const { owner, index } = cursor;
  const slide = deck.slides[owner];
  const objectOrder = deck.objectOrder.filter(key => deck.objects[key].parent === owner);
  const objects = Object.fromEntries(objectOrder.map(id => [id, deck.objects[id]]));
  const base = { ...deck, order: [owner], slides: { [owner]: slide }, objectOrder, objects };
  const groups = new Map<string, number>();
  for (const id of objectOrder) objects[id].groups?.forEach((id, depth) => {
    if (deck.animation?.sequences[id] || deck.animation?.transitions[id]) groups.set(id, depth);
  });
  const tracks = [...groups].sort((a, b) => a[1] - b[1]).map(([group]) => {
    const at = Math.min(index, deck.animation?.sequences[group]?.length ?? 0);
    const ids = objectOrder.filter(id => objects[id].groups?.includes(group));
    const members = Object.fromEntries(ids.map(id => [id, objects[id]]));
    return { local: { ...base, order: [], objectOrder: ids, objects: members }, cursor: { owner: group, index: at } };
  });
  const duration = Math.max(0, ...intervalSteps(base, cursor).map(playbackDuration));
  return (progress = 1, visibilityGroups?: ReadonlySet<string>) => {
    const pose = previewScene(base, cursor, progress, {}, duration);
    if (pose === base) pose.objects = { ...objects };
    for (const track of tracks) {
      const child = previewScene(track.local, track.cursor, track.cursor.index === index ? progress : 1, {}, duration);
      for (const id of child.objectOrder) {
        const initial = objects[id], value = child.objects[id], parent = pose.objects[id];
        if (initial === value) continue;
        const delta = changedFields(initial, value);
        if (delta.x !== undefined) delta.x = parent.x + value.x - initial.x;
        if (delta.y !== undefined) delta.y = parent.y + value.y - initial.y;
        pose.objects[id] = { ...parent, ...mergeFields(parent, delta) };
      }
    }
    for (const id of objectOrder) {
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
    return slidePose({ ...pose, slides: { ...pose.slides, [destination]: pose.slides[destination] ?? deck.slides[destination] } }, owner, destination, deck);
  };
}
