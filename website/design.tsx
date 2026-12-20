import { useRef, useId, useLayoutEffect } from "react";
import Properties from "../src/components/properties";
import Scene from "../src/components/scene";
import { configureStore } from "@reduxjs/toolkit";
import { history } from "../src/api/history";
import { reducers, useAppSelector } from "../src/api/store";
import { previewField, restoreScene } from "../src/api/slides";
import { publish } from "../src/api/cels/studio";
import { emptyScene } from "../src/api/scene";
import { defaultCircle } from "../src/api/style";
import { STRINGS } from "../src/assets/strings.js";
import { Cursor, useExample } from "./example";

export const flower = configureStore({ reducer: reducers, middleware: defaults => defaults().concat(history) });
const s = STRINGS.website;
const ids = ["petal"];
const scene = { ...emptyScene, objectOrder: ids, objects: {
  petal: { parent: null, x: -34, y: -218, width: 68, height: 205, content: {kind: "rectangle" as const},
    style: { ...defaultCircle, radius: 4, strokeWidth: 2 } },
} };
flower.dispatch(publish(scene));
flower.dispatch(restoreScene(scene));

export function Selection({ radius }: { radius: number }) {
  return <g fill="white" stroke="currentColor" strokeWidth="1.5" pointerEvents="none">
    <rect fill="none" x={-radius} y={-radius} width={radius * 2} height={radius * 2} />
    {[-radius, 0, radius].flatMap(x => [-radius, 0, radius].map(y =>
      (x || y) ? <rect key={x + "," + y} x={x - 4} y={y - 4} width="8" height="8" /> : null))}
  </g>;
}

export function Star({ angle, size, resize, selected }: {
  angle: number; size: number; resize?: (scale: number) => void; selected?: boolean;
}) {
  const start = useRef(0);
  return <svg viewBox="-110 -110 220 220" aria-label={s.star} style={{ cursor: resize && "ew-resize" }}
    onPointerDown={e => {
      if (!resize) return;
      start.current = e.clientX - size * 100;
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e => {
      if (resize && e.currentTarget.hasPointerCapture(e.pointerId))
        resize(Math.max(.28, Math.min(1.1, (e.clientX - start.current) / 100)));
    }}>
    <g transform={`rotate(${angle}) scale(${size})`} fill="#3e7cb1">
      {Array.from({ length: 6 }, (_, i) =>
        <rect key={i} x="-11" y="-80" width="22" height="160" transform={`rotate(${i * 30})`} />)}
      {selected && <Selection radius={81}/>}
    </g>
  </svg>;
}

// One authored rectangle, repeated about the center. The inspector and
// SVG renderer use the same Redux edits, paint previews and effects as the app.
export function Artwork({ preview = false }: { preview?: boolean }) {
  const id = useId();
  const { ref, amount, cursor } = useExample(!preview);
  const petal = useAppSelector(state => state.slides.objects.petal);
  const radius = 4 + Math.round(amount * 30);
  useLayoutEffect(() => {
    if (cursor) flower.dispatch(previewField({ id: ids[0], path: "style.radius", value: radius }));
  }, [radius, !!cursor]);
  return <div ref={ref} className="artwork">
    <svg viewBox="-255 -255 510 510" aria-label={s.design}>
      <defs><g id={id}><Scene items={[{ ...petal, kind: "object", id: ids[0] }]}/></g></defs>
      {Array.from({ length: 16 }, (_, i) => <use key={i} href={"#" + id} transform={`rotate(${i * 22.5})`}/>)}
      <circle r="81" fill="#0d1821"/>
      <circle r="47" fill="#a0eec0"/>
      {!preview && <Selection radius={218}/>}
    </svg>
    {!preview && <div className="inspector">
      <Properties ids={ids}/>
      <Cursor time={cursor} x={50 + amount * 46} y={95}/>
    </div>}
  </div>;
}
