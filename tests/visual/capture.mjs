import { deepStrictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { build } from "vite";

const [engine, deck, movie, schedule, output, option] = process.argv.slice(2);
if (option && option !== "--reopen") throw new Error("Unknown option " + option);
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
  const media = join(outDir, "imported");
  const compare = option === "--reopen";
  if (compare) await mkdir(media);
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.protocol === "blob:") return route.continue();
    if (url.origin !== "http://localhost") return route.abort();
    if (url.pathname.startsWith("/media/")) {
      const name = url.pathname.slice(7);
      if (!compare || !/^[a-f0-9-]+\.[a-z0-9]+$/i.test(name)) return route.abort();
      if (route.request().method() === "POST") {
        await writeFile(join(media, name), route.request().postDataBuffer(), { flag: "wx" });
        return route.fulfill({ status: 204 });
      }
      const path = join(outDir, "restored", name);
      return route.fulfill({ path }).catch(error => {
        errors.push(error);
        return route.abort();
      });
    }
    const path = url.pathname === "/fixture" ? deck : join(outDir, url.pathname.slice(1) || "index.html");
    return route.fulfill({ path });
  });
  await page.goto("http://localhost/");
  if (errors.length) throw errors[0];
  const payload = await page.evaluateHandle(name => window.decodeFixture(name), basename(deck));
  const route = await page.evaluate(args => window.loadDeck(args), { payload, compare });
  const changed = [];
  // Recreate the page so the second pass cannot use decoded imports or cached fonts.
  for (const pass of compare ? ["import", "reopen"] : ["import"]) {
    if (pass === "reopen") {
      const input = join(outDir, "import.json");
      const reopened = join(outDir, "scene.json");
      await writeFile(input, await payload.evaluate(edit => JSON.stringify(edit)));
      execFileSync("cargo", ["test", "--lib", "local_import_fixture", "--", "--ignored"], {
        cwd: "src-tauri", stdio: "inherit",
        env: { ...process.env, ELUCIDATE_IMPORT_FIXTURE: input, ELUCIDATE_REOPENED_SCENE: reopened, ELUCIDATE_IMPORT_ASSETS: media },
      });
      await page.reload();
      const scene = await readFile(reopened, "utf8");
      deepStrictEqual(await page.evaluate(scene => window.loadDeck({ scene }), scene), route);
    }
    for (const sample of frames) {
      await page.evaluate(windowSample => window.renderFrame(windowSample), sample);
      await page.waitForFunction(() => !document.querySelector("[data-asset-pending]"));
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      if (errors.length) throw errors[0];
      if (await page.locator("[data-asset-failed]").count()) throw new Error("Missing asset at frame " + sample[0]);
      const file = sample[0] + ".png";
      const target = compare && pass === "import" ? outDir : output;
      const capture = await page.screenshot({ path: join(target, file) });
      if (pass === "reopen") {
        const original = await readFile(join(outDir, file));
        if (!capture.equals(original)) {
          changed.push(sample[0]);
          await writeFile(join(output, "before-" + file), original);
        }
      }
    }
  }
  const coverage = route.map(cue => {
    const samples = frames.filter(([, slide, index]) => slide === cue.slide && index === cue.build);
    return { ...cue, intermediate: samples.filter(([, , , t]) => t > 0 && t < 1).length,
      settled: samples.some(([, , , t]) => t === 1) };
  });
  await writeFile(join(output, "samples.json"), JSON.stringify(frames));
  await writeFile(join(output, "coverage.json"), JSON.stringify(coverage, null, 2));
  console.log(coverage.length, "cues,", frames.length, "samples,", coverage.filter(c => !c.settled).length, "missing settled poses");
  if (changed.length) throw new Error("PNG changed after reopening at frames " + changed.join(", "));
} finally {
  await browser.close();
  await rm(outDir, { recursive: true, force: true });
}
