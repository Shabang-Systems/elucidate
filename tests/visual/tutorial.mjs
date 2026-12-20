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
  await lesson.waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => resolve(null)))));
  assert.equal(new URL(page.url()).hash, "#/tutorial");
  const logo = await button("Start tutorial").boundingBox();
  assert(Math.abs(logo.x + logo.width / 2 - page.viewportSize().width / 2) < 1);
  assert(Math.abs(logo.y + logo.height / 2 - page.viewportSize().height / 2) < 1);
  await click(button("Start"));
  await point(tool("slide"));
  await lesson.getByText("Slide (S)", { exact: true }).waitFor();

  // The slide stays at the drop point in Design and fits on entering Animate.
  const surface = lesson.locator(".lesson-canvas");
  const paper = lesson.locator(".lesson-slide");
  await page.keyboard.press("s");
  await page.evaluate(() => document.fonts.ready.then(() => null));
  const initial = await surface.boundingBox();
  const x = initial.x + initial.width * .36, y = initial.y + initial.height * .28;
  await page.mouse.click(x, y);
  const dropped = await paper.boundingBox();
  assert(Math.abs(dropped.x - x) < 1 && Math.abs(dropped.y - y) < 1);
  assert(dropped.width < initial.width / 2);
  await page.mouse.move(x + 38, y + 46);
  await page.keyboard.press("c");
  const footprint = await paper.locator("rect").boundingBox();
  assert(Math.abs(footprint.x + footprint.width / 2 - (x + 38)) < 1.5);
  assert(Math.abs(footprint.y + footprint.height / 2 - (y + 46)) < 1.5);
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");

  // Activate each tool without moving the mouse again. The first footprint
  // must agree with the point that would be committed by a click.
  for (const key of ["s", "c"]) {
    const canvas = key === "s" ? surface : paper;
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

  // Tab uses the actual picker. Cancelling leaves the same selection and
  // accepting a template carries its fill into the remaining steps.
  await surface.locator('[data-selection="selected"]').waitFor();
  const menu = lesson.locator("dialog[data-templates]");
  await page.keyboard.press("Tab");
  await menu.waitFor();
  await lesson.getByText("Click Mint to apply the mint template").waitFor();
  const star = menu.getByRole("button", { name: "Make Default", exact: true }).last();
  await point(star);
  await menu.getByText("Make Default", { exact: true }).waitFor();
  await click(star);
  await point(menu.getByRole("combobox"));
  await point(menu.getByRole("button", { name: "Clear Default", exact: true }).last());
  await menu.getByText("Clear Default", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden" });
  await page.keyboard.press("Tab");
  await menu.getByRole("combobox").fill("Mi");
  await click(menu.getByRole("button", { name: "Mint", exact: true }));
  await menu.waitFor({ state: "hidden" });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await click(tool("animation"));
  await paper.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)).then(() => null));
  assert((await paper.boundingBox()).width > dropped.width);
  await click(button("Add keyframe"));
  const circle = lesson.locator("button.bg-circle");
  assert.equal(await circle.evaluate(el => getComputedStyle(el).backgroundColor), "rgb(160, 238, 192)");
  const center = box => ({ x: box.x + box.width/2, y: box.y + box.height/2 });
  const start = await circle.boundingBox();
  const example = lesson.locator("[data-example-cursor]");
  await page.waitForFunction(() => document.querySelector("[data-example-cursor]")?.getAnimations().length);
  const hint = await example.evaluate(node => {
    const frame = node.getAnimations()[0].effect.getKeyframes()[0];
    const matrix = new DOMMatrix(frame.transform);
    return { x: matrix.e, y: matrix.f };
  });
  assert(Math.hypot(hint.x - center(start).x, hint.y - center(start).y) < 1);
  await point(circle);
  await example.waitFor({ state: "hidden" });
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
  await lesson.getByText("Click the dashed line to change speed", { exact: true }).waitFor();
  await page.mouse.click(marker.x, marker.y);
  const duration = lesson.getByRole("textbox", { name: "Duration", exact: true });
  await duration.waitFor();
  assert.equal(await duration.inputValue(), "0.6");
  await click(duration);
  await page.keyboard.type("1.2");
  await page.keyboard.press("Enter");
  await lesson.getByRole("heading", { name: "Click Play to watch the circle" }).waitFor();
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
  await click(button("Show shadows"));
  await arrow.waitFor();
  await click(button("Play"));
  await click(button("Pause"));
  await click(button("Keyframe 0"));
  assert.deepEqual(await circle.boundingBox(), start);
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await circle.boundingBox(), end);
  const begun = Date.now();
  await click(button("Play"));
  await lesson.locator("h1").filter({ hasText: "for keyframe 2" }).waitFor();
  assert(Date.now() - begun >= 1100);
  await click(button("Add keyframe"));
  assert.equal(await lesson.locator('[aria-current="step"]').innerText(), "2");
  await click(tool("visibility"));
  await button("Click the circle to hide it").waitFor();
  await click(circle);
  assert.equal(await circle.evaluate(el => getComputedStyle(el).borderStyle), "dashed");
  await click(button("Add keyframe"));
  await click(circle);
  assert.equal(await circle.evaluate(el => getComputedStyle(el).backgroundColor), "rgb(160, 238, 192)");
  await lesson.locator("kbd").filter({ hasText: /^(⇧|Shift[+])TAB$/ }).waitFor();
  await page.keyboard.press("Shift+Tab");
  await point(lesson.locator('[data-gesture="hover"]'));
  const port = lesson.locator('[data-gesture="connect"]');
  await lesson.getByRole("heading", { name: "Drag the dot towards slide 2 to play it next" }).waitFor();
  await point(port);
  await page.mouse.down();
  const dest = center(await lesson.locator("[data-destination]").boundingBox());
  await page.mouse.move(dest.x + 45, dest.y, { steps: 6 });
  await page.mouse.up();
  await lesson.locator("[data-route]").waitFor();
  await page.waitForFunction(() => document.querySelector("[data-example-cursor]")?.getAnimations().length);
  await click(button("Start here"));
  await click(button("End here"));
  assert.equal(await lesson.locator('[data-automatic="true"]').count(), 0);
  await click(tool("present"));
  const stage = lesson.locator("main [data-gesture=click]");
  await stage.waitFor();
  const slide = lesson.locator("main div:not(nav *) > [data-stage=one]").last();
  assert.equal(await slide.getAttribute("data-index"), "0");
  const practiceStart = Date.now();
  const done = await button("Done").boundingBox();
  assert(done.x > page.viewportSize().width * .75 && done.y > page.viewportSize().height * .8);
  await click(stage);
  await lesson.getByText("Click Export to render your slides").waitFor();
  assert(Date.now() - practiceStart >= 1100);
  assert.equal(await slide.getAttribute("data-index"), "1");
  await click(lesson.locator("button[title=Export]"));
  for (const format of ["HTML", "PDF", "PPTX"]) {
    const option = lesson.locator(":popover-open button").filter({ hasText: format });
    await option.waitFor();
    assert(await option.isDisabled());
  }
  await page.keyboard.press("Escape");
  await lesson.locator(":popover-open").waitFor({ state: "hidden" });
  const completion = lesson.getByRole("heading", { name: "That’s it! Press Done when you are ready." });
  await completion.waitFor();
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => document.querySelector("main div:not(nav *) > [data-stage=one]")?.dataset.index === "2");
  const notes = lesson.getByRole("textbox", { name: "Presenter notes" });
  await notes.fill("Rehearsal");
  await click(lesson.locator("button[data-slide=two]"));
  await lesson.locator("main div:not(nav *) > [data-stage=two]").waitFor();
  await click(lesson.locator("button[data-slide=one]"));
  await slide.waitFor();
  assert.equal(await notes.inputValue(), "Rehearsal");
  assert(await completion.isVisible());
  await lesson.evaluate(el => {
    window.fadedThrough = false;
    // Start the reading clock on the actual paint, before Playwright polls.
    el.addEventListener("animationend", event => {
      if (event.target.matches('svg[aria-label="We are glad you are here."]'))
        window.greetingReady = performance.now();
    });
    const check = () => {
      if (!el.querySelector("[data-practice]")) return;
      if (getComputedStyle(el).opacity !== "1") window.fadedThrough = true;
      requestAnimationFrame(check);
    };
    check();
  });
  await click(button("Done"));
  await lesson.getByRole("heading", { name: /Welcome to/ }).waitFor();
  await lesson.getByRole("img", { name: "We are glad you are here." }).waitFor();
  assert.equal(await button("Get Started").isVisible(), false);
  assert.equal(await page.evaluate(() => window.fadedThrough), false);
  const greeting = await lesson.getByRole("img", { name: "We are glad you are here." }).evaluate(el => ({
    duration: parseFloat(getComputedStyle(el).animationDuration),
    delay: parseFloat(getComputedStyle(el).animationDelay),
  }));
  assert(greeting.delay >= .8 && greeting.delay <= 1.2 && greeting.duration <= .4);
  const finish = await lesson.getByRole("button", { name: "Get Started", includeHidden: true }).elementHandle();
  await page.waitForFunction(el => getComputedStyle(el).visibility === "visible", finish);
  const pause = await page.evaluate(() => performance.now() - window.greetingReady);
  const welcomeDelay = await lesson.locator("h1").evaluate(el => parseFloat(getComputedStyle(el).animationDelay));
  const interval = (greeting.delay - welcomeDelay) * 1000;
  const untilMorph = pause + greeting.duration * 1000;
  assert(Math.abs(untilMorph - 1.25 * interval) < 100, `Morph started after ${untilMorph} ms`);
  await lesson.getByRole("img", { name: "We hope you enjoy making stunning elucidations." }).waitFor();
  assert.equal(await lesson.locator("h1").evaluate(el => getComputedStyle(el).fontSize), "24px");
  await click(button("Get Started"));
  await page.waitForFunction(() => {
    const lesson = document.querySelector("dialog[data-tutorial]");
    return lesson && Number(getComputedStyle(lesson).opacity) < 1;
  });
  await lesson.waitFor({ state: "hidden" });
  // Observe from document creation so even a one-frame flash fails this check.
  await page.addInitScript(() => {
    window.tours = 0;
    new MutationObserver(records => {
      for (const { addedNodes } of records) for (const node of addedNodes) {
        if (node.matches?.("[data-tutorial]") || node.querySelector?.("[data-tutorial]")) window.tours++;
      }
    }).observe(document, { subtree: true, childList: true });
  });
  for (const hash of ["", "#/welcome"]) {
    await page.goto("http://localhost/" + hash);
    await page.reload();
    await page.locator(hash ? "main h1" : "[data-tool=slide]").first().waitFor();
    assert.equal(await page.evaluate(() => window.tours), 0);
    await page.evaluate(() => window.dispatchEvent(new Event("elucidate:tutorial")));
    await lesson.waitFor();
    if (!hash) {
      await page.reload();
      await page.locator("[data-tool=slide]").first().waitFor();
      await page.waitForURL("http://localhost/#/");
      assert.equal(await page.evaluate(() => window.tours), 0);
      continue;
    }
    await click(button("Skip"));
    await lesson.waitFor({ state: "hidden" });
    assert.equal(new URL(page.url()).hash, hash || "#/");
  }
} finally {
  await browser.close();
}
