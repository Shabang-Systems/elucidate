import { expect, test } from "bun:test";
import { waitForExportAssets } from "../src/player/export-assets";

function exportHost() {
  const state = {
    pending: true, failed: false, disconnected: false, cleared: false,
    notify: () => {}, expire: () => {},
  };
  const defaultView = {
    MutationObserver: class {
      constructor(callback: () => void) { state.notify = callback; }
      observe() {}
      disconnect() { state.disconnected = true; }
    },
    setTimeout(callback: () => void) { state.expire = callback; return 5; },
    clearTimeout(id:number) { state.cleared = id===5; },
  };
  const host = {
    ownerDocument:{defaultView,fonts:{status:"loaded"}},
    querySelector(selector:string) {
      return selector==="[data-asset-pending]" ? state.pending : state.failed;
    },
  } as unknown as Element;
  return {host,state};
}

test("export waits for the last pending asset without a repaint", async () => {
  const {host,state} = exportHost();
  const ready = waitForExportAssets(host);
  state.notify();
  await Promise.resolve();
  expect(state.disconnected).toBe(false);
  state.pending = false;
  state.notify();
  await ready;
  expect(state.disconnected && state.cleared).toBe(true);
});

test("export releases its observer and timer after a failed or stalled load", async () => {
  for (const timeout of [false,true]) {
    const {host,state} = exportHost();
    const ready = waitForExportAssets(host);
    if (timeout) state.expire();
    else {
      state.failed = true;
      state.pending = false;
      state.notify();
    }
    await expect(ready).rejects.toThrow(timeout ? "asset_timeout" : "asset_missing");
    expect(state.disconnected && state.cleared).toBe(true);
  }
});
