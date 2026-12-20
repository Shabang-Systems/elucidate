// Design changes a property wherever its value is authored. Sparse animation
// records stay sparse, including numeric indices inside Bézier node lists.
const bounds: Record<string, [number, number]> = {
  width: [.001, Infinity], height: [.001, Infinity], opacity: [0, 1], offset: [0, 1],
  shadowOriginX: [0,100], shadowOriginY: [0,100],
  shadowSkewX: [-89.99999,89.99999], shadowSkewY: [-89.99999,89.99999],
  brightness: [-100, 100], contrast: [-100, 100],
  strokeWidth: [0, 100], blur: [0, 100], oval: [0, 100], grayscale: [0, 100], depth: [0, 100], size: [1, 1024],
  fontWeight: [1, 1000], fontWidth: [50, 200],
  repeatCount: [1, 128], repeatX: [-1000, 1000], repeatY: [-1000, 1000],
  bulletGap: [0, 1024], lineHeight: [50, 500], radius: [0, 10000], ratio: [0, 99],
};

export function rebase(value: unknown, before: unknown, after: unknown, sparse: boolean, field = "", skipRuns = false): unknown {
  if (before === after) return value;
  if (typeof value === "number" && typeof before === "number" && typeof after === "number") {
    if (value === before) return after;
    const shifted = value + (after - before);
    if (field === "start") return ((shifted % 360) + 360) % 360;
    if (field === "sweep") return shifted < 0 ? Math.max(-360, Math.min(-1, shifted)) : Math.min(360, Math.max(1, shifted));
    const limits = bounds[field];
    return limits ? Math.min(limits[1], Math.max(limits[0], shifted)) : shifted;
  }
  if (value && before && after && typeof value === "object" && typeof before === "object" && typeof after === "object"
      && field !== "runs" && (!Array.isArray(before) || (Array.isArray(after) && before.length === after.length))) {
    const target = value as Record<string, unknown>;
    const a = before as Record<string, unknown>, b = after as Record<string, unknown>;
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if ((skipRuns && key === "runs") || a[key] === b[key] || (sparse && !Object.prototype.hasOwnProperty.call(target, key))) continue;
      const next = rebase(target[key], a[key], b[key], sparse, key, skipRuns);
      if (next === undefined) delete target[key];
      else target[key] = next;
    }
    return value;
  }
  return JSON.stringify(value) === JSON.stringify(before) ? after : value;
}
