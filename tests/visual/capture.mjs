import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { build } from "vite";

const [engine, deck, movie, schedule, output] = process.argv.slice(2);
if (!output) throw new Error("Expected engine, deck, reference movie, schedule.json and new output directory");
const frames = JSON.parse(await readFile(schedule, "utf8"));
const seen = new Set();
for (const [frame, slide, index, progress] of frames) {
  if (![frame, slide, index].every(Number.isSafeInteger) || frame < 0 || slide < 1 || index < 0 ||
      !Number.isFinite(progress) || progress < 0 || progress > 1 || seen.has(frame))
    throw new Error("Invalid or repeated sample at frame " + frame);
  seen.add(frame);
}
const { streams: [viewport] } = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0",
  "-show_entries", "stream=width,height", "-of", "json", resolve(movie)], { encoding: "utf8" }));
const playwright = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const browser = await playwright[engine].launch({ executablePath: process.env.BROWSER_PATH });
const outDir = await mkdtemp(join(tmpdir(), "elucidate-visual-"));
try {
  await mkdir(output);
  await build({ logLevel: "error", build: { outDir, emptyOutDir: true }, plugins: [{
    name: "test-stage",
    transformIndexHtml: { order: "pre", handler: html => html.replace("/src/main.tsx", "/tests/visual/stage.jsx") },
  }] });
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", error => errors.push(error));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.protocol === "blob:") return route.continue();
    if (url.origin !== "http://localhost") return route.abort();
    const path = url.pathname === "/fixture" ? deck : join(outDir, url.pathname.slice(1) || "index.html");
    return route.fulfill({ path });
  });
  await page.goto("http://localhost/");
  if (errors.length) throw errors[0];
  const route = await page.evaluate(name => window.loadDeck(name), basename(deck));
  const coverage = route.map(cue => {
    const samples = frames.filter(([, slide, index]) => slide === cue.slide && index === cue.build);
    return { ...cue, intermediate: samples.filter(([, , , t]) => t > 0 && t < 1).length,
      settled: samples.some(([, , , t]) => t === 1) };
  });
  for (const sample of frames) {
    await page.evaluate(windowSample => window.renderFrame(windowSample), sample);
    await page.waitForFunction(() => !document.querySelector("[data-asset-pending]"));
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    if (errors.length) throw errors[0];
    if (await page.locator("[data-asset-failed]").count()) throw new Error("Missing asset at frame " + sample[0]);
    await page.screenshot({ path: join(output, sample[0] + ".png") });
  }
  await writeFile(join(output, "samples.json"), JSON.stringify(frames));
  await writeFile(join(output, "coverage.json"), JSON.stringify(coverage, null, 2));
  console.log(coverage.length, "cues,", frames.length, "samples,", coverage.filter(c => !c.settled).length, "missing settled poses");
} finally {
  await browser.close();
  await rm(outDir, { recursive: true, force: true });
}
