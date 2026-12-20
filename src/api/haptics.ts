import type { Snap } from "./alignment";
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

export function alignmentFeedback(snap: Snap, previous?: Snap, edges = false) {
  if ((["x", "y"] as const).some(axis => {
    const match = snap[axis];
    const old = previous?.[axis];
    return match && (old?.anchor !== match.anchor || (!edges && old.offset !== match.offset));
  })) hapticTick();
}
