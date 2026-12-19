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

test("a cold jump and preload wait for one decode and retry after failure", async () => {
  const original = globalThis.Image;
  const urls: string[] = [];
  let started!: () => void;
  const start = new Promise<void>(resolve => { started = resolve; });
  let finish!: () => void;
  const decoding = new Promise<void>(resolve => { finish = resolve; });
  globalThis.Image = class {
    src = "";
    async decode() {
      urls.push(this.src);
      started();
      await decoding;
      if (urls.length === 1) throw new Error("invalid image");
    }
  } as unknown as typeof Image;
  try {
    const blob = new Blob(["picture"], { type: "image/png" });
    const request = retainImage(blob);
    await start;
    expect(urls).toHaveLength(1);
    finish();
    await expect(request).rejects.toThrow("invalid image");
    await expect(fetch(urls[0])).rejects.toThrow();
    const [a, b] = await Promise.all([retainImage(blob), retainImage(blob)]);
    expect(urls).toHaveLength(2);
    expect(a.url).toBe(urls[1]);
    expect(b.url).toBe(a.url);
    releaseImage(a);
    releaseImage(b);
    await expect(fetch(urls[1])).rejects.toThrow();
  } finally {
    finish();
    if (original) globalThis.Image = original;
    else Reflect.deleteProperty(globalThis, "Image");
  }
});
