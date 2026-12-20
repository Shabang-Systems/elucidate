import assert from "node:assert/strict";
import { resolve } from "node:path";

export async function openEditor(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(5000);
  await page.route("http://localhost/**", route => {
    const path = new URL(route.request().url()).pathname.slice(1);
    return route.fulfill({ path: resolve("dist", path || "index.html") });
  });
  await page.goto("http://localhost/");
  const point = async target => {
    await target.scrollIntoViewIfNeeded();
    const rect = await target.boundingBox();
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    // Test the browser's actual hit target before sending a native pointer event.
    assert(await target.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x, y)), [x, y]), String(target));
    await page.mouse.move(x, y);
  };
  const click = async target => {
    await point(target);
    await page.mouse.down();
    await page.mouse.up();
  };
  return { page, point, click };
}
