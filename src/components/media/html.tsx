import { useLayoutEffect, useMemo, useRef } from "react";
import { useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { sanitizeHtml } from "../../api/media/html";
import { playbackHead, sandboxHead, htmlSource } from "./html-source";

export type HtmlProps = { source: string; width: number; height: number };

// Animate needs synchronous access for both motion and the static keyframes
// it swaps in. Keep Design previews in an opaque origin. Neither runs scripts.
export function HtmlFrame({ source, onReady }: { source: string; onReady?: (doc: Document) => void }) {
  const animate = useAppSelector(state => state.studio.enabled);
  const synchronous = animate || !!onReady;
  const page = useMemo(() => sanitizeHtml(source), [source]);
  const frame = useRef<HTMLIFrameElement>(null);
  useLayoutEffect(() => {
    if (frame.current) htmlSource.set(frame.current, page);
    if (!synchronous) return;
    // srcDoc navigation can paint about:blank during the first motion tick.
    // Populate the sandbox synchronously before measuring either endpoint.
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    doc.open();
    doc.write(playbackHead + page);
    doc.close();
    onReady?.(doc);
  }, [page, onReady, synchronous]);
  return (
    <iframe
      key={synchronous ? source : undefined}
      ref={frame}
      title={STRINGS.html.preview}
      tabIndex={-1}
      sandbox={synchronous ? "allow-same-origin" : ""}
      referrerPolicy="no-referrer"
      className="pointer-events-none block size-full border-0"
      srcDoc={synchronous ? undefined : sandboxHead + page}
    />
  );
}

export function HtmlObject({ source, width, height }: HtmlProps) {
  return (
    <foreignObject width={width} height={height} pointerEvents="none">
      <HtmlFrame source={source} />
    </foreignObject>
  );
}
