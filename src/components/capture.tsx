import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { store } from "../api/store";
import type { Box } from "../api/scene";
import { snapshot } from "../player/snapshot";
import Scene, { type Item } from "./scene";

// Share the exact same offscreen scene for slide previews and clipboard PNGs.
export function createCapture() {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none;contain:strict";
  host.inert = true;
  document.body.append(host);
  const root = createRoot(host);
  let stopped = false;
  return {
    dispose() {
      stopped = true;
      queueMicrotask(() => { root.unmount(); host.remove(); });
    },
    async render(items: Item[], { x,y,width,height }: Box, scale: number, images?: Map<string,string>) {
      host.style.width = width+"px";
      host.style.height = height+"px";
      flushSync(() => root.render(<Provider store={store}>
        <svg width={width} height={height} viewBox={`${x} ${y} ${width} ${height}`}>
          <Scene items={items} ghost zoom={scale}/>
        </svg>
      </Provider>));
      await document.fonts.ready;
      const limit = performance.now() + 10000;
      while (!stopped && host.querySelector("[data-asset-pending]") && performance.now() < limit)
        await new Promise(requestAnimationFrame);
      if (stopped || host.querySelector("[data-asset-pending],[data-asset-failed]")) throw new Error("capture_unavailable");
      return snapshot(host.querySelector("svg")!, Math.round(width*scale), Math.round(height*scale), images);
    },
  };
}
