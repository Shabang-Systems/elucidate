import { expect, test } from "bun:test";
import { configureStore } from "@reduxjs/toolkit";
import { emptyAnimation } from "../src/api/animation";
import { insertCel } from "../src/api/cels/author";
import { publish, seek, setDesk, studioReducer } from "../src/api/cels/studio";
import { emptyScene } from "../src/api/scene";
import { treeReducer } from "../src/api/tree";

test("pending text commits to the outgoing pose before selection, mode or playhead changes", async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  const events = Object.assign(new EventTarget(), { innerWidth: 1000 });
  Object.defineProperty(globalThis, "window", { configurable: true, value: events });
  try {
    const { beforeSelection, history } = await import("../src/api/history");
    const { editScene, editText, restoreScene, setSelection, slidesReducer } = await import("../src/api/slides");
    const animation = structuredClone(emptyAnimation);
    insertCel(animation, "s", 0);
    const box = { x: 0, y: 0, width: 400, height: 100 };
    const scene = { ...emptyScene, animation, order: ["s"], objectOrder: ["t"],
      slides: { s: { ...box, children: ["t"], name: null } },
      objects: { t: { ...box, parent: "s", content: { kind: "text" as const, text: "Before" } } } };
    for (const action of [setSelection([]), seek({ owner: "s", index: 0 }), setDesk({ enabled: false, slide: "" })]) {
      const store = configureStore({
        reducer: { studio: studioReducer, slides: slidesReducer, tree: treeReducer },
        middleware: defaults => defaults().concat(history),
      });
      store.dispatch(publish(scene));
      store.dispatch(restoreScene(scene));
      store.dispatch(setDesk({ enabled: true, slide: "s" }));
      store.dispatch(seek({ owner: "s", index: 1 }));
      store.dispatch(editText("t"));
      events.addEventListener(beforeSelection, () => {
        store.dispatch(editScene({ type: "setText", id: "t", text: "After" }));
        store.dispatch(editText(null));
      }, { once: true });
      store.dispatch(action);
      const { studio, slides } = store.getState();
      expect(slides.viewport.selection.editing).toBeNull();
      expect(studio.base.objects.t.content).toMatchObject({ text: "Before" });
      expect(studio.base.animation?.transitions[animation.sequences.s[0].id].changes.t.content).toEqual({ text: "After" });
    }
  } finally {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
