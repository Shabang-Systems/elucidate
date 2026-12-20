// Run after bun run build, with the same browser settings as capture.mjs.
import assert from "node:assert/strict";
import { resolve } from "node:path";

const engine = process.argv[2] ?? "webkit";
const playwright = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const browser = await playwright[engine].launch({ executablePath: process.env.BROWSER_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(5000);
  await page.route("http://localhost/**", route => {
    const path = new URL(route.request().url()).pathname.slice(1);
    return route.fulfill({ path: resolve("dist", path || "index.html") });
  });
  await page.goto("http://localhost/");
  const lesson = page.locator("dialog[data-tutorial]");
  const click = name => lesson.getByRole("button", { name, exact: true }).first().click();
  const tool = id => lesson.locator(`[data-tool="${id}"]`);
  await click("Start");
  await tool("slide").hover();
  await lesson.getByText("Slide (S)", { exact: true }).waitFor();

  // Activate each tool without moving the mouse again. The first footprint
  // must agree with the point that would be committed by a click.
  for (const key of ["s", "c"]) {
    const canvas = lesson.locator(".aspect-video");
    const bounds = await canvas.boundingBox();
    const x = bounds.x + 106, y = bounds.y + 118;
    await page.mouse.move(x, y);
    await page.keyboard.press(key);
    const preview = await canvas.locator("rect").boundingBox();
    const offset = key === "c" ? .5 : 0;
    assert(Math.abs(preview.x + offset * preview.width - x) < 1.5);
    assert(Math.abs(preview.y + offset * preview.height - y) < 1.5);
    await page.mouse.click(x, y);
  }

  await tool("animation").click();
  await click("Add keyframe");
  const circle = lesson.locator("button.bg-circle");
  const start = await circle.boundingBox();
  await circle.hover();
  await page.mouse.down();
  await page.mouse.move(start.x + 302, start.y + 28, { steps: 6 });
  await page.mouse.up();
  const end = await circle.boundingBox();
  assert(end.x > start.x + 200);
  for (const hide of [false, true]) {
    if (hide) await click("Show shadows");
    await click("Keyframe 0");
    assert.deepEqual(await circle.boundingBox(), start);
    assert.equal(await lesson.locator('[aria-current="step"]').innerText(), "0");
    await click("Keyframe 1");
    assert.deepEqual(await circle.boundingBox(), end);
    assert.equal(await lesson.locator('[aria-current="step"]').innerText(), "1");
    assert.equal(await lesson.getByRole("button", { name: "Show shadows" }).getAttribute("aria-pressed"), String(!hide));
  }
  await click("Play");
  await click("Pause");
  await click("Keyframe 0");
  assert.deepEqual(await circle.boundingBox(), start);
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await circle.boundingBox(), end);
  await click("Play");
  await lesson.locator('[data-tool="measure"][data-guide="action"]').waitFor();
} finally {
  await browser.close();
}
