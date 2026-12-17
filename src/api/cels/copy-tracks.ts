import type { Animation } from "../animation";

// The ID map includes the slide, its groups and artwork. Slide routes belong
// to the surrounding deck. Only the internal tracks travel with a template.
export function copyTracks(source: Animation, target: Animation, ids: Map<string, string>) {
  const fresh = (key: string) => {
    if (!ids.has(key)) ids.set(key, crypto.randomUUID());
    return ids.get(key)!;
  };
  for (const [owner, frames] of Object.entries(source.sequences)) {
    if (ids.has(owner)) target.sequences[fresh(owner)] = frames.map(f => ({ ...f, id: fresh(f.id) }));
  }
  for (const [item, start] of Object.entries(source.introduced)) {
    if (ids.has(item) && ids.has(start)) target.introduced[fresh(item)] = fresh(start);
  }
  for (const h of source.handles) {
    if (ids.has(h.owner) && ids.has(h.object)) target.handles.push({
      ...h, id: crypto.randomUUID(), owner: fresh(h.owner), object: fresh(h.object), start: fresh(h.start),
    });
  }
  for (const [key, step] of Object.entries(source.transitions)) {
    if (!ids.has(key)) continue;
    const changes = Object.fromEntries(Object.entries(step.changes).map(([id, patch]) => {
      const change = { ...patch };
      if (patch.widget) for (const field of ["object", "a", "b"]) {
        const ref = patch[field];
        if (typeof ref === "string") change[field] = fresh(ref);
      }
      return [fresh(id), change];
    }));
    target.transitions[fresh(key)] = { ...step, changes,
      morphs: step.morphs.map(m => ({ ...m, from: fresh(m.from), to: fresh(m.to) })),
      connect: step.connect.map(c => ({ ...c, id: fresh(c.id), source: fresh(c.source), target: fresh(c.target) })),
      disconnect: step.disconnect.map(fresh),
    };
  }
}
