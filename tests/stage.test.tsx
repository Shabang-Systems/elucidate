import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Provider } from "react-redux";
import { emptyScene, type Scene } from "../src/api/scene";
import { emptyAnimation, entrance } from "../src/api/animation";
import { successors } from "../src/player/sequence";

test("a delayed cut holds the outgoing final build even without a transition record", async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  const ratio = Object.getOwnPropertyDescriptor(globalThis, "devicePixelRatio");
  if (!ratio) Object.defineProperty(globalThis, "devicePixelRatio", { configurable: true, value: 1 });
  if (!original) Object.defineProperty(globalThis, "window", { configurable: true, value: Object.assign(new EventTarget(), { innerWidth: 1200 }) });
  try {
    const { store } = await import("../src/api/store");
    const { Stage } = await import("../src/player/stage");
    const page = { x: 0, y: 0, width: 1920, height: 1080, children: [], name: null };
    const animation = structuredClone(emptyAnimation);
    const deck: Scene = { ...emptyScene, order: ["a", "b"], animation, slides: {
      a: { ...page, width: 1080, background: "#551155" }, b: { ...page, x: 2400, background: "#3E7CB1" },
    } };
    animation.sequences.a = [{id: "last", name: "", automatic: false, delay: 0}];
    entrance(animation, "last").changes.a = { background: "#A0EEC0" };
    animation.slideLinks = { link: { from: "a", to: "b", delay: 1, automatic: false } };
    for (const explicit of [false, true]) {
      if (explicit) entrance(animation, "link").ease = "cut";
      const [cue] = successors(deck, { owner: "a", index: 1 });
      const render = (progress: number) => renderToStaticMarkup(
        <Provider store={store}><Stage deck={deck} cue={cue} progress={progress}/></Provider>
      );
      const held = render(0), landed = render(1);
      expect(held).toContain("#A0EEC0");
      expect(held).toContain('viewBox="2400 0 1080 1080"');
      expect(landed).toContain("#3E7CB1");
      expect(landed).toContain('viewBox="2400 0 1920 1080"');
    }
  } finally {
    if (!ratio) Reflect.deleteProperty(globalThis, "devicePixelRatio");
    if (!original) Reflect.deleteProperty(globalThis, "window");
  }
});
