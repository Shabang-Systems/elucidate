import tailwindcss from "@tailwindcss/vite";
import { build, defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
// @ts-expect-error type error without @types/node package
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;

// Compile the same renderer as a single offline script. Only the export
// command imports this module, keeping the extra bundle out of editor startup.
const player: Plugin = {
  name: "offline-player",
  resolveId(id) { if (id === "virtual:player") return "\0virtual:player"; },
  async load(id) {
    if (id !== "\0virtual:player") return;
    const result = await build({
      configFile: false, oxc: { jsx: { development: false, runtime: "automatic" } }, publicDir: false, logLevel: "error",
      define: { "process.env.NODE_ENV": JSON.stringify("production") },
      plugins: [
        { name: "inline-pdf-resources", enforce: "pre", transform(code, source) {
          if (source.endsWith("/pdf-fonts.ts")) return code.replace("?url&no-inline", "?url&inline");
        } },
        tailwindcss(),
      ],
      build: {
        write: false, minify: true, reportCompressedSize: false,
        lib: { entry: "src/player/standalone.tsx", name: "Elucidate", formats: ["iife"] },
        rolldownOptions: { output: { codeSplitting: false } },
      },
    });
    const output = (Array.isArray(result) ? result[0] : result).output;
    let js = "", css = "";
    for (const file of output) {
      if (file.type === "chunk") {
        for (const source of Object.keys(file.modules)) if (source.includes("/src/")) this.addWatchFile(source);
        js += file.code;
      }
      else if (file.fileName.endsWith(".css")) css += file.source;
      else throw new Error("Unbundled player asset " + file.fileName);
    }
    return "export const js=" + JSON.stringify(js) + ",css=" + JSON.stringify(css);
  },
};

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react(), tailwindcss(), player],

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
