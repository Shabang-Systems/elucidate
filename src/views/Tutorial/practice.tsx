import { configureStore } from "@reduxjs/toolkit";
import { useState, useSyncExternalStore } from "react";
import { Provider } from "react-redux";
import { emptyAnimation, entrance } from "../../api/animation";
import { slideSize, type Point, type Scene } from "../../api/scene";
import { restoreScene } from "../../api/slides";
import { reducers } from "../../api/store";
import { defaultCircle } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";
import { Preview } from "../../player/preview";
import { Gesture } from "./gesture";

const labels = STRINGS.tutorial;
const prompts = { advance: labels.practice, export: labels.export, done: labels.practiceDone };

export function Practice({ start, end, diameter, duration, fill, finish, back }: {
  start: Point; end: Point; diameter: number; duration: number; fill: string; finish: () => void; back: () => void;
}) {
  const [step, setStep] = useState<"advance" | "export" | "done">("advance");
  // Tutorial coordinates are one third of the editor's 1920 × 1080 slide.
  const [store] = useState(() => {
    const position = (p: Point) => ({ x: 3 * (p.x - diameter / 2), y: 3 * (p.y - diameter / 2) });
    const style = { ...defaultCircle, fill };
    const animation = structuredClone(emptyAnimation);
    animation.start = "one";
    animation.ends = ["two"];
    animation.slideLinks = { route: { from: "one", to: "two", automatic: false, delay: 0 } };
    animation.sequences.one = ["move", "hide", "show"].map(id => ({ id, name: "", automatic: false, delay: 0 }));
    entrance(animation, "move").changes.circle = { ...position(end), timing: { ease: "ease", duration } };
    entrance(animation, "hide").changes.circle = { show: false };
    entrance(animation, "show").changes.circle = { show: true };
    const deck: Scene = {
      order: ["one", "two"], objectOrder: ["circle", "square"], animation,
      slides: {
        one: { ...slideSize, x: 0, y: 0, name: null, children: ["circle"] },
        two: { ...slideSize, x: 2080, y: 0, name: null, children: ["square"] },
      },
      objects: {
        circle: { parent: "one", ...position(start), width: 3 * diameter, height: 3 * diameter, style, content: { kind: "circle" } },
        square: { parent: "two", x: 852, y: 432, width: 216, height: 216, style, content: { kind: "rectangle" } },
      },
    };
    const editor = configureStore({ reducer: reducers });
    editor.dispatch(restoreScene(deck));
    return editor;
  });
  const { slides } = useSyncExternalStore(store.subscribe, store.getState);
  return <Provider store={store}>
    <section data-practice="" className="absolute inset-0 pb-12">
      <Preview deck={slides} guide={{ step, setStep }} onExit={back} />
      <header data-tauri-drag-region className="absolute inset-x-0 top-0 grid h-12 place-items-center">
        <h1 aria-live="polite" className="text-lg font-semibold tracking-tight">{prompts[step]}</h1>
      </header>
      <button className="absolute bottom-3 right-[4%] cursor-pointer rounded-lg bg-ocean px-5 py-1.5 text-sm font-medium text-white motion-safe:animate-[start-pulse_1500ms_ease-in-out_infinite]" onClick={finish}>
        {labels.done}
      </button>
      {step !== "done" && <Gesture key={step} step={step} />}
    </section>
  </Provider>;
}
