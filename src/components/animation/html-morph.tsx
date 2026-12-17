import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { htmlMotion } from "../../api/morph/html";
import { mix } from "../../api/morph/contour";
import { HtmlFrame, type HtmlProps } from "../media/html";
import type { Point } from "../../api/scene";

type Endpoint = HtmlProps & Point & { opacity?: number };

export function HtmlMorph({ from, to, progress }: { from: Endpoint; to: Endpoint; progress: number }) {
  const anchor = useRef<SVGGElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  // WebKit composites animated iframe layers outside SVG foreignObject
  // transforms. Project the SVG pose onto a sibling HTML surface instead.
  const [host, setHost] = useState<Element | null>(null);
  useLayoutEffect(() => {
    setHost(anchor.current?.ownerSVGElement?.parentElement ?? null);
  }, []);
  useLayoutEffect(() => {
    const matrix = anchor.current?.getScreenCTM();
    if (!matrix || !overlay.current || !host) return;
    const bounds = host.getBoundingClientRect();
    overlay.current.style.transform = new DOMMatrix()
      .translate(-bounds.left, -bounds.top)
      .multiply(matrix)
      .toString();
  });
  const [a, left] = useState<Document>();
  const [b, right] = useState<Document>();
  const tracks = useRef<ReturnType<typeof htmlMotion>>([]);
  useLayoutEffect(() => {
    if (!a || !b) return;
    tracks.current = htmlMotion(a, b);
    return () => {
      for (const track of tracks.current) track.cancel();
      tracks.current = [];
    };
  }, [a, b]);
  useLayoutEffect(() => {
    for (const track of tracks.current) track.seek(progress);
  }, [a, b, progress]);
  const width = mix(from.width, to.width, progress),
    height = mix(from.height, to.height, progress);
  return (
    <g ref={anchor} transform={`translate(${mix(from.x, to.x, progress)} ${mix(from.y, to.y, progress)})`}>
      {host &&
        createPortal(
          <div
            ref={overlay}
            className="pointer-events-none absolute top-0 left-0 isolate origin-top-left overflow-hidden"
            style={{ width, height, opacity: mix(from.opacity ?? 1, to.opacity ?? 1, progress) }}
          >
            {[from, to].map((item, i) => (
              <div
                key={i}
                className="absolute top-0 left-0 origin-top-left mix-blend-plus-lighter"
                style={{
                  width: item.width,
                  height: item.height,
                  transform: `scale(${width / item.width},${height / item.height})`,
                  opacity: i ? progress : 1 - progress,
                }}
              >
                <HtmlFrame source={item.source} onReady={i ? right : left} />
              </div>
            ))}
          </div>,
          host,
        )}
    </g>
  );
}
