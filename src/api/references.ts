import type { Scene } from "./scene";

// Expand one level only. Mutual references remain finite and editable.
export function displayText(source: string, scene: Scene) {
  return source.replace(/\[\[id:([\w.-]+)\](?:\[([^\]\n]*)\])?\]/g, (match, id, label) => {
    if (label !== undefined) return label;
    const content = scene.objects[id]?.content;
    return content?.kind === "text" ? content.text : scene.slides[id]?.name ?? match;
  });
}
