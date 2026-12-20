// Run after bun run build, with the same browser settings as capture.mjs.
import assert from "node:assert/strict";
import { openEditor } from "./editor.mjs";

const engine = process.argv[2] ?? "webkit";
const playwright = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const browser = await playwright[engine].launch({ executablePath: process.env.BROWSER_PATH });
try {
  const { page, point, click } = await openEditor(browser);
  const lesson = page.locator("dialog[data-tutorial]");
  const button = name => lesson.getByRole("button", { name, exact: true }).first();
  const tool = id => lesson.locator(`[data-tool="${id}"]`);
  await click(button("Start"));
  await point(tool("slide"));
  await lesson.getByText("Slide (S)", { exact: true }).waitFor();

  // Freeze the zoom as the slide lands near the corner. The demo surface stays
  // fixed, so a shortcut can start the next tool before the zoom finishes.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => document.addEventListener("animationstart", event => {
    if (event.animationName === "fit-slide") event.target.getAnimations()[0].pause();
  }));
  await page.keyboard.press("s");
  const surface = lesson.locator(".aspect-video");
  const initial = await surface.boundingBox();
  const x = initial.x + initial.width * .85, y = initial.y + initial.height * .85;
  await page.mouse.click(x, y);
  await page.waitForFunction(() => document.getAnimations().some(a => a.animationName === "fit-slide" && a.playState === "paused"));
  assert.deepEqual(await surface.boundingBox(), initial);
  await page.mouse.move(x - 30, y - 30);
  await page.keyboard.press("c");
  const footprint = await surface.locator("rect").boundingBox();
  assert(Math.abs(footprint.x + footprint.width / 2 - (x - 30)) < 1.5);
  assert(Math.abs(footprint.y + footprint.height / 2 - (y - 30)) < 1.5);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");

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

  await click(tool("animation"));
  await click(button("Add keyframe"));
  const circle = lesson.locator("button.bg-circle");
  const start = await circle.boundingBox();
  await point(circle);
  await page.mouse.down();
  await page.mouse.move(start.x + 302, start.y + 28, { steps: 6 });
  await page.mouse.up();
  const end = await circle.boundingBox();
  assert(end.x > start.x + 200);
  const arrow = lesson.locator("[data-motion]");
  const marker = await arrow.evaluate(el => {
    const { a, b, e, f } = el.getScreenCTM();
    return { x: e, y: f, scale: Math.hypot(a, b), angle: Math.atan2(b, a) };
  });
  assert(Math.abs(marker.scale - 1) < .01);
  assert(Math.abs(marker.x - (start.x + end.x + end.width) / 2) < 1);
  assert(Math.abs(marker.y - (start.y + end.y + end.height) / 2) < 1);
  assert(Math.abs(marker.angle - Math.atan2(end.y-start.y, end.x-start.x)) < .01);
  for (const hide of [false, true]) {
    if (hide) await click(button("Show shadows"));
    await click(button("Keyframe 0"));
    assert.deepEqual(await circle.boundingBox(), start);
    assert.equal(await arrow.count(), 0);
    assert.equal(await lesson.locator('[aria-current="step"]').innerText(), "0");
    await click(button("Keyframe 1"));
    assert.deepEqual(await circle.boundingBox(), end);
    assert.equal(await arrow.count(), hide ? 0 : 1);
    assert.equal(await lesson.locator('[aria-current="step"]').innerText(), "1");
    assert.equal(await lesson.getByRole("button", { name: "Show shadows" }).getAttribute("aria-pressed"), String(!hide));
  }
  await click(button("Play"));
  await click(button("Pause"));
  await click(button("Keyframe 0"));
  assert.deepEqual(await circle.boundingBox(), start);
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await circle.boundingBox(), end);
  await click(button("Play"));
  await lesson.locator('[data-tool="measure"][data-guide="action"]').waitFor();

  await point(tool("measure"));
  await lesson.getByText("Measure (M)", { exact: true }).waitFor();
  await click(tool("measure"));
  const ring = await lesson.locator(".aspect-video > span[aria-hidden]").boundingBox();
  const anchor = { x: ring.x + ring.width/2, y: ring.y + ring.height/2 };
  const center = box => ({ x: box.x + box.width/2, y: box.y + box.height/2 });
  const destination = center(end);
  await page.mouse.move(anchor.x, anchor.y);
  await page.mouse.down();
  await page.mouse.move(destination.x, destination.y, { steps: 6 });
  await page.mouse.up();
  await click(button("Click the highlighted ring"));
  for (const axis of ["x","y"]) await click(lesson.locator(`[data-lock="${axis}"]`));
  await click(button("Click the middle rectangle"));
  await click(lesson.locator('[data-lock="distance"]'));

  // Drag beyond the locked length. The solver keeps the circle on its orbit.
  const radius = p => Math.hypot(p.x-anchor.x, p.y-anchor.y);
  await point(circle);
  await page.mouse.down();
  await page.mouse.move(anchor.x, anchor.y + 150, { steps: 6 });
  const constrained = await circle.boundingBox();
  assert(Math.abs(radius(center(constrained)) - radius(destination)) < 1);
  assert(center(constrained).y > anchor.y + 70);
  await page.mouse.up();
  await click(tool("design"));
  await click(tool("present"));
  const transport = title => lesson.locator(`button[title="${title}"]`);
  const playing = lesson.getByRole("img", { name: "Transition playing" });
  for (const method of ["click", "arrow", "key"]) {
    assert.deepEqual(await circle.boundingBox(), start);
    if (method === "click") await click(button("Click slide to advance"));
    if (method === "arrow") await click(transport("Next"));
    if (method === "key") await page.keyboard.press("ArrowRight");
    await playing.waitFor();
    await transport("Export").waitFor({ state: "visible" });
    await lesson.locator('[data-guide="action"][title="Export"]').waitFor();
    assert.deepEqual(await circle.boundingBox(), constrained);
    await click(transport("Export"));
    if (method === "click") await click(transport("Restart"));
    if (method === "arrow") {
      await click(transport("Exit presentation"));
      await click(tool("present"));
    }
  }
  await click(lesson.getByRole("button", { name: /HTML/ }));
  await lesson.waitFor({ state: "hidden" });
} finally {
  await browser.close();
}
