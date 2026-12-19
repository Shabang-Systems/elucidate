// An offscreen export can outlive the window's repaint loop. The media
// components remove their pending markers when React commits the artwork.
export async function waitForExportAssets(host: Element) {
  const { fonts, defaultView } = host.ownerDocument;
  const pending = "[data-asset-pending]";
  if (host.querySelector(pending)) {
    if (!defaultView) throw new Error("asset_missing");
    let observer: MutationObserver | undefined;
    let timeout: number | undefined;
    try {
      await new Promise<void>((resolve, reject) => {
        observer = new defaultView.MutationObserver(() => {
          if (!host.querySelector(pending)) resolve();
        });
        observer.observe(host, {childList:true, subtree:true, attributeFilter:["data-asset-pending"]});
        timeout = defaultView.setTimeout(() => reject(new Error("asset_timeout")), 30000);
      });
    } finally {
      observer?.disconnect();
      defaultView.clearTimeout(timeout);
    }
  }
  if (host.querySelector("[data-asset-failed]")) throw new Error("asset_missing");
  if (fonts.status === "loading") await fonts.ready;
}
