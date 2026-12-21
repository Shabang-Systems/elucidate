import { STRINGS } from "../../assets/strings.js";
import preview from "./preview.html?raw";
import { invoke } from "@tauri-apps/api/core";
import type { Scene } from "../../api/scene";
import { snapshot } from "../snapshot";
import { buildCues, buildSamples } from "./film";
import { renderFrames } from "./render";

type Input = { deck: Scene; owner: string; index: number; end: number | null; fps: number };

export async function renderPreview() {
  const { deck, owner, index, end, fps } = await invoke<Input>("render_input");
  const cues = buildCues(deck, owner, index, end ?? index);
  let count = 0;
  for await (const { stage } of renderFrames(deck, cues, cue => buildSamples(cue, fps))) {
    const svg = stage.querySelector("svg")!;
    const { width, height } = svg.viewBox.baseVal;
    const scale = 1920 / Math.max(width, height);
    const url = await snapshot(svg, Math.round(width * scale), Math.round(height * scale));
    const raw = atob(url.slice(url.indexOf(",") + 1));
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
    await invoke("write_frame", bytes);
    count++;
  }
  return end === null ? null : preview
    .replace("{{title}}", STRINGS.files.name)
    .replace("{{play}}", STRINGS.player.playPause)
    .replace("{{frame}}", STRINGS.editor.frame)
    .replace("{{count}}", String(count))
    .replace("{{fps}}", String(fps));
}
