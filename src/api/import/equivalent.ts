export function equivalent(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a-b)<1e-8;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const keys = Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwnProperty.call(b,k) &&
    equivalent(Reflect.get(a,k),Reflect.get(b,k)));
}
