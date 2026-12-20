import { spawn } from "node:child_process";
import { build } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

// A classic script also runs when the site is opened directly from disk.
const serve = process.argv.includes("--serve");
const output = await build({
  configFile: false,
  root: "website",
  publicDir: "../design/social",
  plugins: [react(), tailwind()],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: "../docs/assets/landing", emptyOutDir: true,
    watch: serve ? {} : null,
    lib: { entry: "main.tsx", name: "Elucidate", formats: ["iife"], fileName: () => "page.js", cssFileName: "page" },
  },
});

if (serve) {
  // Start the manual once the initial assets exist. Zensical watches docs/ itself.
  let running = false;
  output.on("event", event => {
    if (running || event.code !== "END") return;
    running = true;
    const server = spawn("uvx", ["zensical@0.1.7", "serve"], { stdio: "inherit" });
    server.on("exit", code => process.exit(code ?? 0));
  });
}
