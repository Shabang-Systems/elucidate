import { useLayoutEffect, useRef, useState } from "react";
import { htmlMotion } from "../../api/morph/html";
import { mix } from "../../api/morph/contour";
import { HtmlFrame, type HtmlProps } from "../media/html";
import type { Point } from "../../api/scene";

type Endpoint = HtmlProps & Point;

export function HtmlMorph({ from, to, progress }: { from: Endpoint; to: Endpoint; progress: number }) {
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
    <foreignObject x={mix(from.x, to.x, progress)} y={mix(from.y, to.y, progress)} width={width} height={height}>
      <div className="relative isolate size-full overflow-hidden">
        {[from, to].map((item, i) => (
          <div
            key={i}
            className="absolute top-0 left-0 mix-blend-plus-lighter"
            style={{ width: item.width, height: item.height, opacity: i ? progress : 1 - progress }}
          >
            <HtmlFrame source={item.source} onReady={i ? right : left} />
          </div>
        ))}
      </div>
    </foreignObject>
  );
}
