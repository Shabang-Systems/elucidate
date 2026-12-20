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
  const button = name => page.getByRole("button", { name, exact: true });
  const point = async target => {
    await target.scrollIntoViewIfNeeded();
    const rect = await target.boundingBox();
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  };
  const click = async target => {
    await point(target);
    await page.mouse.down();
    await page.mouse.up();
  };
  await click(button("Skip"));
  await click(page.locator('[data-tool="text"]').first());
  await page.mouse.click(340, 280);
  const box = page.locator("[contenteditable=true][data-object]");
  await box.waitFor();
  await page.keyboard.type("One two three");
  await box.evaluate(el => {
    const node = el.firstChild.firstChild;
    window.getSelection().setBaseAndExtent(node, 4, node, 7);
  });
  await page.waitForFunction(() => window.getSelection().toString() === "two");
  const font = button("Font");
  const search = page.getByRole("textbox", { name: "Search fonts" });
  const courier = page.getByRole("option", { name: "Courier New" });
  const middle = box.locator("span").filter({ hasText: /^two$/ });
  for (const commit of [false, true]) {
    await click(font);
    await search.fill("Courier");
    await point(courier);
    await middle.waitFor();
    assert.match(await middle.evaluate(el => getComputedStyle(el).fontFamily), /Courier New/);
    if (!commit) {
      await page.keyboard.press("Escape");
      await search.waitFor({ state: "hidden" });
      assert.equal(await box.locator("span").count(), 1);
    } else await click(courier);
  }
  assert.equal(await font.innerText(), "Courier New");
  await click(button("Style"));
  await click(page.getByRole("option", { name: "Bold Italic" }));
  const size = page.getByRole("textbox", { name: "Font size" });
  await click(size);
  await size.fill("48");
  await size.press("Enter");
  await box.press("Escape");
  await box.waitFor({ state: "hidden" });
  const spans = await page.locator("foreignObject [data-object] span").evaluateAll(els => els.map(el => {
    const css = getComputedStyle(el);
    return [el.textContent, css.fontFamily.split(",")[0].replaceAll('"', ""), css.fontSize, css.fontWeight, css.fontStyle];
  }));
  assert.deepEqual(spans.map(row => row[0]), ["One ", "two", " three"]);
  assert.deepEqual(spans[1], ["two", "Courier New", "48px", "700", "italic"]);
  assert.equal(spans[0][1], "Arial");
  assert.deepEqual(spans[0].slice(1), spans[2].slice(1));
} finally {
  await browser.close();
}
