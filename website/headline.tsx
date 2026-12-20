import { useEffect, useRef, useState } from "react";
import { eased } from "../src/api/cels/timing";
import { defaultText, defaultType } from "../src/api/style";
import { STRINGS } from "../src/assets/strings.js";
import { TextMorph } from "../src/components/animation/text-morph";
import type { Item } from "../src/components/scene";

const { tagline, words } = STRINGS.website;
const morph = { from: "before", to: "after", mode: "morph", unit: "character", matching: "position" } as const;
const lines: Item[] = words.map((text, index) => ({
  kind: "object", id: String(index), x: 0, y: 0, width: 740, height: 146, content: { kind: "text", text },
  style: { ...defaultText, typography: { ...defaultType, font: "Switzer", face: "bold",
    size: 110, letterSpacing: -4.8, lineHeight: 120, vertical: "top" } },
}));

export function Headline() {
  const ref = useRef<SVGSVGElement>(null);
  const [position, setPosition] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void document.fonts.load("700 110px Switzer").then(() => { if (alive) setReady(true); });
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let timer = 0, frame = 0, index = 0;
    const start = () => {
      const begin = performance.now();
      const tick = (now: number) => {
        const t = Math.max(0, Math.min(1, (now - begin) / 700));
        if (t < 1) {
          setPosition(index + eased({ ease: "ease" }, t));
          frame = requestAnimationFrame(tick);
        } else {
          index = (index + 1) % words.length;
          setPosition(index);
          timer = window.setTimeout(start, 2100);
        }
      };
      frame = requestAnimationFrame(tick);
    };
    const stop = () => { clearTimeout(timer); cancelAnimationFrame(frame); };
    const observer = new IntersectionObserver(([entry]) => {
      stop();
      setPosition(index);
      if (entry.isIntersecting && !reduced.matches) timer = window.setTimeout(start, 2100);
    });
    observer.observe(ref.current!);
    return () => { alive = false; observer.disconnect(); stop(); };
  }, []);
  const i = Math.floor(position), j = (i + 1) % words.length;
  return <h1 aria-label={tagline + " " + words[0]}>{tagline}
    <svg ref={ref} viewBox="0 0 740 146" aria-hidden="true">
      {ready ? <TextMorph from={lines[i]} to={lines[j]} leftText={words[i]} rightText={words[j]} morph={morph} progress={position - i}/>
        : <text y="104" fontSize="110" letterSpacing="-4.8" fill="currentColor">{words[0]}</text>}
    </svg>
  </h1>;
}
