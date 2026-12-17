import type { Morph, Transition } from "../animation";
import type { Content } from "../scene";

type Layer = { id: string; show?: boolean; content?: Content };

// Reserve authored pairs first, then pair visible copies in stacking order.
export function* imageMorphs(step: Transition, before: Layer[], after: Layer[]): Generator<Morph> {
  const reserved = new Set(step.morphs.flatMap(pair => [pair.from, pair.to]));
  const available = new Map<string, string[]>();
  for (const item of before) {
    if (item.content?.kind !== "image" || item.show === false || reserved.has(item.id) || step.changes[item.id]?.unlinked) continue;
    const src = item.content.src;
    const queue = available.get(src) ?? [];
    queue.push(item.id);
    available.set(src, queue);
  }
  for (const item of after) {
    if (item.content?.kind !== "image" || item.show === false || reserved.has(item.id) || step.changes[item.id]?.unlinked) continue;
    const from = available.get(item.content.src)?.shift();
    if (!from) continue;
    yield { from, to: item.id, mode: "move", matching: "content", unit: "textbox" };
  }
}
