import { pathToFileURL } from "node:url";

const [engine, file, limit = "500"] = process.argv.slice(2);
if (!file || !Number.isSafeInteger(+limit) || +limit < 1) throw new Error("Expected engine, player.html and optional cue count");
const playwright = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const browser = await playwright[engine].launch({ executablePath: process.env.BROWSER_PATH });
try {
  const audience = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await audience.context().setOffline(true);
  await audience.goto(pathToFileURL(file).href);
  const { cues, order, animation } = await audience.evaluate(() => JSON.parse(document.querySelector("#deck").textContent).deck);
  await audience.getByRole("button", { name: "Current and next" }).click();
  const popup = audience.waitForEvent("popup");
  await audience.locator("button.bg-ocean").click();
  const presenter = await popup;
  await audience.bringToFront();

  // The first stage in the selected presenter layout is Current. Ignore Next.
  const windows = [audience, presenter];
  for (const page of windows) {
    await page.locator("main [data-stage]").first().waitFor();
    await page.evaluate(() => {
      window.samples = [];
      const observer = new MutationObserver(records => {
        const stage = document.querySelector("main [data-stage]");
        if (!stage || !records.some(record => stage.contains(record.target))) return;
        window.samples.push([stage.dataset.stage, Number(stage.dataset.index), performance.now()]);
      });
      observer.observe(document.querySelector("main"), { attributes: true, subtree: true, childList: true, characterData: true });
    });
  }

  let cue = { owner: animation?.start ?? order[0], index: 0 };
  let count = 0;
  const visited = new Set();
  while (cue && (count < +limit || cue.automatic)) {
    const key = JSON.stringify([cue.owner, cue.index]);
    if (visited.has(key)) throw new Error("Cycle in playback route at " + key);
    visited.add(key);
    count++;
    const next = cues[cue.owner][cue.index][0];
    if (!next?.automatic) {
      const { owner, index } = cue;
      await presenter.waitForFunction(([id, build]) => {
        const stage = document.querySelector("main [data-stage]");
        return stage?.dataset.stage === id && Number(stage.dataset.index) === build && document.querySelector(".bg-presenter-ready") !== null;
      }, [owner, index]);
      if (next && count < +limit) {
        await audience.waitForTimeout(150);
        await audience.keyboard.press("ArrowRight");
      }
    }
    cue = next;
  }

  for (const page of windows) {
    const samples = await page.evaluate(() => window.samples);
    const intervals = [];
    for (let i = 1; i < samples.length; i++) {
      const [owner, build, time] = samples[i];
      const [prior, index, start] = samples[i - 1];
      if (owner === prior && build === index) intervals.push({ slide: order.indexOf(owner) + 1, build, ms: time - start });
    }
    intervals.sort((a, b) => b.ms - a.ms);
    console.log(JSON.stringify({ engine, screen: page === audience ? "audience" : "presenter",
      cues: count, intervals: intervals.length, p95: intervals[Math.floor(intervals.length * .05)]?.ms,
      longest: intervals.slice(0, 5) }));
  }
} finally {
  await browser.close();
}
