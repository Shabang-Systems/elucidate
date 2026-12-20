import { build } from "vite";

export function buildStage(outDir) {
  return build({ logLevel: "error", build: { outDir, emptyOutDir: true }, plugins: [{
    name: "test-stage",
    transformIndexHtml: { order: "pre", handler: html => html.replace("/src/main.tsx", "/tests/visual/stage.jsx") },
  }] });
}
