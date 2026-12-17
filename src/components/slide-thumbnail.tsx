import { memo, useLayoutEffect, useRef, useState } from "react";
import type { Item } from "./scene";

// Keep the decoded snapshot above the live art until its replacement has
// painted. A reversal cancels the pending hand-off on that same SVG image.
export const SlideThumbnail = memo(function SlideThumbnail({ page, src, reduced, settle }: {
  page: Item; src: string; reduced: boolean; settle: (id: string, ready: boolean) => void;
}) {
  const [loaded, load] = useState<string>();
  const image = useRef<SVGImageElement>(null);
  useLayoutEffect(() => {
    if (loaded !== src) return;
    const node = image.current!;
    if (!reduced && !node.style.opacity) return;
    let cancelled = false;
    const frame = () => new Promise(requestAnimationFrame);
    const swap = async () => {
      if (!reduced) {
        const end = performance.now() + 5000;
        const svg = node.ownerSVGElement;
        while (!cancelled && performance.now() < end && svg?.querySelector("[data-asset-pending]")) await frame();
        await frame();
      }
      await frame();
      if (cancelled) return;
      node.style.opacity = reduced ? "1" : "0";
      if (!reduced) return;
      await frame();
      await Promise.allSettled(node.getAnimations().map(a => a.finished));
      if (!cancelled) settle(page.id, true);
    };
    void swap();
    return () => { cancelled = true; if (reduced) settle(page.id, false); };
  }, [src, loaded, reduced, page.id, settle]);
  return <image ref={image} href={src} onLoad={() => load(src)} x={page.x} y={page.y} width={page.width} height={page.height}
    className="opacity-0 transition-opacity duration-100" preserveAspectRatio="none"
    pointerEvents="none" data-thumbnail={page.id}/>;
});
