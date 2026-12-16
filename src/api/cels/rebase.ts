import type { Animation } from "../animation";

type Fields = Record<string, unknown>;

// A pose can still be in Rust's queue when the user appends the next cel.
// Apply only the metadata edits made since the UI's last confirmed snapshot.
export function rebaseAnimation(before: Animation, after: Animation, confirmed: Animation) {
  const rebase = (a: Fields, b: Fields, c: Fields): Fields => {
    const result = { ...c };
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const from = a[key], to = b[key];
      if (JSON.stringify(from) === JSON.stringify(to)) continue;
      if (!(key in b)) delete result[key];
      else if (to && typeof to === "object" && !Array.isArray(to)) {
        result[key] = rebase((from ?? {}) as Fields, to as Fields, (c[key] ?? {}) as Fields);
      } else result[key] = to;
    }
    return result;
  };
  return rebase(before, after, confirmed) as Animation;
}
