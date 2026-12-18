import { expect, test } from "bun:test";
import { releaseImage, retainImage } from "../src/api/media/image-url";

test("concurrent copies share one URL until the final picture is released", async () => {
  const files = ["first", "first", "other"].map(data => new Blob([data], { type:"image/png" }));
  const [a,b,c] = await Promise.all(files.map(retainImage));
  const differentType = await retainImage(new Blob(["first"], { type:"image/jpeg" }));
  expect(a.url).toBe(b.url);
  expect(a.url).not.toBe(c.url);
  expect(a.url).not.toBe(differentType.url);
  releaseImage(b);
  expect(await (await fetch(a.url)).text()).toBe("first");
  releaseImage(a);
  await expect(fetch(a.url)).rejects.toThrow();
  expect(await (await fetch(c.url)).text()).toBe("other");
  releaseImage(c);
  releaseImage(differentType);
  const reopened = await retainImage(files[0]);
  expect(reopened.url).not.toBe(a.url);
  releaseImage(reopened);
});
