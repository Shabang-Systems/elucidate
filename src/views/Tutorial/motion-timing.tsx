import { configureStore, createNextState, type Middleware } from "@reduxjs/toolkit";
import { useLayoutEffect, useRef, useState } from "react";
import { Provider } from "react-redux";
import { emptyAnimation, entrance } from "../../api/animation";
import { animate, publish, setDesk } from "../../api/cels/studio";
import { emptyScene } from "../../api/scene";
import { reducers } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { AppearanceFields } from "../../components/cels/appearance-fields";
import { EdgePanel } from "../../components/cels/edge";
import { LinkTiming } from "../../components/cels/link-timing";

// Run the same controls as a motion path, but keep the exercise out of undo and autosave.
export function MotionTiming({ duration, commit }: { duration: number; commit: (value: number) => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const [demo] = useState(() => {
    const animation = createNextState(emptyAnimation, data => {
      entrance(data, "move").changes.circle = { timing: { ease: "ease", duration } };
    });
    const applyDuration: Middleware = () => forward => action => {
      if (animate.match(action)) {
        const seconds = action.payload.transitions.move.changes.circle.timing?.duration;
        if (seconds !== undefined && seconds !== duration) commit(seconds);
      }
      return forward(action);
    };
    const editor = configureStore({ reducer: reducers, middleware: defaults => defaults().concat(applyDuration) });
    editor.dispatch(publish({ ...emptyScene, animation }));
    editor.dispatch(setDesk({ slide: "move", enabled: true }));
    return editor;
  });
  useLayoutEffect(() => {
    const tray = panel.current!;
    const edge = tray.closest("dialog")!.querySelector("[data-edge]")!;
    const row = tray.querySelector<HTMLElement>("[data-duration]")!;
    for (const sibling of row.parentElement!.children)
      if (sibling instanceof HTMLElement && sibling !== row) sibling.inert = true;
    const fit = () => {
      const box = edge.getBoundingClientRect();
      const right = Math.min(box.right + 32, innerWidth - tray.offsetWidth - 8);
      const left = right > box.right || box.left < tray.offsetWidth + 40 ? right : box.left - 32 - tray.offsetWidth;
      tray.style.left = Math.max(8, left) + "px";
      tray.style.top = Math.max(8, Math.min(box.top + box.height / 2 - row.offsetTop, innerHeight - tray.offsetHeight - 8)) + "px";
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return <Provider store={demo}>
    <EdgePanel ref={panel} label={STRINGS.animation.motion}>
      <LinkTiming id="circle" />
      <AppearanceFields id="circle" />
    </EdgePanel>
  </Provider>;
}
