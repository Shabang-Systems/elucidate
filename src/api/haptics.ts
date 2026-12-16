import { invoke, isTauri } from "@tauri-apps/api/core";

const enabled = navigator.platform.startsWith("Mac") && isTauri();
let lastTick = -Infinity;

// Coalesce rapid crossings so a fast drag doesn't queue a stream of taps.
export function hapticTick() {
  if (!enabled) return;
  const now = performance.now();
  if (now - lastTick < 75) return;
  lastTick = now;
  void invoke("alignment_feedback").catch(console.error);
}
