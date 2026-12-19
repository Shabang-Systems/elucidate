import type { TextRun } from "./style";
import type { Point } from "./scene";
import type { Motion } from "./cels/motion";

export type Morph = {
  from: string; to: string;
  mode: "move" | "morph" | "crossfade" | "typewriter" | "draw" | "scale" | "wipe" | "instant";
  unit: "textbox" | "paragraph" | "line" | "word" | "character" | "glyph" | "custom";
  matching: "content" | "position" | "manual";
  anchors?: [number, number][];
  copy?: boolean;
};
export type Pose = { frameOffset?: [number, number]; stretch?: [number, number]; opacity?: number; rotation?: number; show?: boolean; paragraphs?: number[] };
export type TextSteps = { unit: "character" | "word"; offsets: number[]; interval: number; backwards?: boolean };
export type Timing = { runHolds?: { until: number; runs: TextRun[] }[]; textSteps?: TextSteps; hue?: number; rgb?: boolean; temporaryOpacity?: number; absoluteOpacity?: boolean; flash?: "in" | "out"; offset?: number; cycles?: number; autoReverse?: boolean; ramp?: [number, number]; spin?: boolean; blinks?: number; duration?: number; ease: string; curve?: [number, number, number, number] };
export type Change = Pose & { timing?: Timing; emphasisTiming?: Timing; rotationTiming?: Timing; unlinked?: boolean; appear?: string; disappear?: string; motion?: Motion; [key: string]: unknown };
export type Connection = { id: string; source: string; target: string; property: string; targetProperty?: string; factor?: number; offset: number };
export type Pin = Point & { id: string; owner: string; object: string; property: string; start: string };
export type Keyframe = { id: string; name: string; automatic: boolean; delay: number };
export type Transition = {
  duration: number;
  ease?: string;
  curve?: Timing["curve"];
  changes: Record<string, Change>;
  morphs: Morph[];
  connect: Connection[];
  disconnect: string[];
};
export const slideEffects = [
  "push", "cover", "pull", "wipe", "split", "blinds", "checker", "comb",
  "randomBar", "dissolve", "random", "cut",
  "wheel", "strips", "diamond", "plus", "circle", "zoom", "wedge", "flash", "newsflash",
] as const;
export type SlideEffect = {
  kind: typeof slideEffects[number] | "morph" | "fade";
  variant?: typeof slideEffects[number];
  dir?: string;
  orient?: string;
  spokes?: number;
};
export type SlideLink = { effect?: SlideEffect; stagedFade?: boolean; throughBlack?: boolean; from: string; to: string; automatic: boolean; delay: number };
export type Animation = {
  start?: string;
  ends?: string[];
  endDelays?: Record<string, number>;
  slideLinks?: Record<string, SlideLink>;
  sequences: Record<string, Keyframe[]>;
  introduced: Record<string, string>;
  transitions: Record<string, Transition>;
  handles: Pin[];
};
export const emptyAnimation: Animation = { sequences: {}, transitions: {}, introduced: {}, handles: [] };

export function entrance(animation: Animation, id: string) {
  return animation.transitions[id] ??= {
    duration: 0.6, changes: {}, morphs: [], connect: [], disconnect: [],
  };
}

export function connections(animation: Animation, owner: string, index: number) {
  const active = new Map<string, Connection>();
  const frames = animation.sequences[owner] ?? [];
  for (const id of [owner, ...frames.slice(0, index).map(f => f.id)]) {
    const t = animation.transitions[id];
    if (!t) continue;
    for (const link of t.connect) active.set(link.id, link);
    for (const removed of t.disconnect) active.delete(removed);
  }
  return [...active.values()];
}
