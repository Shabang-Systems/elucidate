// Run after bun run build, with the same browser settings as capture.mjs.
import assert from "node:assert/strict";
import { openEditor } from "./editor.mjs";

const engine = process.argv[2] ?? "webkit";
const playwright = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const browser = await playwright[engine].launch({ executablePath: process.env.BROWSER_PATH });
try {
  const { page, click } = await openEditor(browser);
  const errors = [], external = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("https://invalid.example/**", route => {
    external.push(route.request().url());
    return route.abort();
  });
  await click(page.getByRole("button", { name: "Skip", exact: true }));
  await page.locator('[data-tool="html"]').click({ button: "right" });
  await click(page.locator('[role="menu"]:visible button').filter({ hasText: "SVG" }));
  const dialog = page.getByRole("dialog", { name: "SVG" });
  const source = dialog.locator(".cm-content");
  const ok = dialog.getByRole("button", { name: "OK" });
  const importSource = text => dialog.locator('input[type="file"]').setInputFiles({
    name: "sample.svg", mimeType: "image/svg+xml", buffer: Buffer.from(text),
  });
  await source.waitFor();
  await importSource("<svg><path>");
  await dialog.locator("button:disabled").waitFor();
  await importSource(`<svg width="200" height="100" onload="throw 1">
    <defs><circle id="mark" r="45" cx="100" cy="50"/></defs>
    <use href="#mark" fill="red"/>
    <image href="https://invalid.example/remote"/>
    <script>throw 2</script>
  </svg>`);
  const preview = dialog.locator("image");
  const clean = decodeURIComponent(await preview.getAttribute("href"));
  assert.match(clean, /href="#mark"/);
  assert.doesNotMatch(clean, /onload|script|invalid.example/);
  await click(ok);
  const artwork = page.locator('[data-editor-canvas] image[href^="data:image/svg+xml"]:visible').first();
  const box = await artwork.boundingBox();
  assert(Math.abs(box.width / box.height - 2) < .01);
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  assert.match(await source.innerText(), /#mark/);
  await source.selectText();
  await page.keyboard.insertText('<svg viewBox="0 0 10 10"><rect width="10" height="10" fill="blue"/></svg>');
  await dialog.locator('image[href*="blue"]').waitFor();
  await click(ok);
  assert.match(await artwork.getAttribute("href"), /blue/);
  assert.deepEqual(await artwork.boundingBox(), box);
  await page.keyboard.press("g");
  await source.waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
} finally {
  await browser.close();
}
