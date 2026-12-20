import { configureStore } from "@reduxjs/toolkit";
import { Crosshair, Link2, RotateCcw, Ruler } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { emptyAnimation, entrance } from "../src/api/animation";
import { driveField } from "../src/api/cels/drive";
import { solveWidgets } from "../src/api/cels/solve";
import { publish, setDesk } from "../src/api/cels/studio";
import { history } from "../src/api/history";
import { emptyScene } from "../src/api/scene";
import { reducers, useAppDispatch, useAppSelector } from "../src/api/store";
import { STRINGS } from "../src/assets/strings.js";
import { Controls } from "../src/components/cels/controls";
import { useCel } from "../src/components/cels/use-cel";
import type { Item } from "../src/components/scene";
import { useExample } from "./example";
import { Pulley, limit, sides } from "./simulate";

// This slide has its own editor so the flower's selection and edits stay local.
export const lab = configureStore({ reducer: reducers, middleware: defaults => defaults().concat(history) });
const surface = { id: "pulley", kind: "slide", x: 0, y: 0, width: 560, height: 654 } as const;
const animation = { ...emptyAnimation, transitions: {} };
const step = entrance(animation, surface.id);
for (const [i, side] of sides.entries()) {
  const x = 128 + 304 * i;
  const a = side + "Top", b = side + "End";
  step.changes[a] = { widget: "handle", x, y: 176, locks: { x: true, y: true } };
  step.changes[b] = { widget: "handle", x, y: 386, locks: {} };
  step.changes[side] = { widget: "measure", x, y: 281, a, b, angle: 90, distance: 210,
    minimum: 210 - limit, maximum: 210 + limit, locks: { angle: true, distance: true } };
}
step.connect.push({ id: "rope", source: "left", target: "right", property: "distance", factor: -1, offset: 420 });
const initial = { ...emptyScene, animation, order: [surface.id], slides: {
  pulley: { ...surface, children: [], name: null },
} };
lab.dispatch(publish(initial));
lab.dispatch(setDesk({ enabled: true, slide: surface.id }));
const tools = [["connect", Link2], ["handle", Crosshair], ["measure", Ruler]] as const;
const s = STRINGS.animation;

export function Constraints() {
  const dispatch = useAppDispatch();
  const { ref, amount, cursor } = useExample();
  const [zoom, scale] = useState(1);
  const { owner, data, transition, modify } = useCel();
  const { tool, widgetDraft } = useAppSelector(state => state.studio);
  const { changes, connect } = transition!;
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => scale(entry.contentRect.width / surface.width));
    observer.observe(ref.current!.querySelector(".mechanism")!);
    return () => observer.disconnect();
  }, []);
  const draft = widgetDraft ? { ...changes, [widgetDraft.id]: widgetDraft.value } : changes;
  const points = solveWidgets({ ...data, transitions: { [owner]: { ...transition!, changes: draft } } }, owner, 0, {});
  const items = new Map<string, Item>([[owner, surface]]);
  // Preserve the last visible pose when a visitor removes a constraint.
  const last = useRef(points);
  const [free, setFree] = useState<Record<string, { x: number; y: number }>>({});
  const ends = sides.map(side => points.get(side + "End") ?? free[side] ?? last.current.get(side + "End")!);
  useLayoutEffect(() => {
    const previous = last.current;
    last.current = points;
    if (points.size >= previous.size) return;
    const detached = sides.filter(side => previous.has(side + "End") && !points.has(side + "End"));
    if (detached.length) setFree(old => ({ ...old, ...Object.fromEntries(
      detached.map(side => [side, previous.get(side + "End")!]),
    ) }));
  }, [data, widgetDraft]);
  const move = (i: number, x: number, y: number) => {
    const side = sides[i], id = side + "End";
    if (!points.has(id)) return setFree(old => ({ ...old, [side]: { x, y } }));
    const pivot = points.get(side + "Top");
    const measure = points.get(side);
    const coupled = connect.some(link => link.source === side || link.target === side);
    const driven = pivot && measure && (measure.locks.distance || coupled) &&
      driveField(points, connect, side, "distance", Math.hypot(x-pivot.x, y-pivot.y));
    modify((_, t) => {
      if (driven) t.changes[driven.id] = driven.value;
      if (!driven || !measure?.locks.angle) t.changes[id] = { ...points.get(id), x, y };
      // Store the solved endpoints with the demonstration so disconnecting
      // the rope leaves each half where the visitor moved it.
      if (driven) {
        const result = solveWidgets({ ...data, transitions: { [owner]: t } }, owner, 0, {});
        for (const name of sides) for (const key of [name, name + "End"]) {
          const solved = result.get(key);
          if (solved) t.changes[key] = solved;
        }
      }
    });
  };
  useLayoutEffect(() => {
    if (cursor) move(0, 128, 386 + (amount * 2 - 1) * (limit - 9));
  }, [amount, !!cursor]);
  return <div ref={ref}>
    <Pulley ends={ends} move={move} cursor={cursor}>
      <Controls items={items} widgets={points} zoom={zoom} hidden={new Set()}/>
    </Pulley>
    <div className="tray mx-auto mt-5">
      {tools.map(([id, Icon]) => <button key={id} title={s[id]} aria-label={s[id]} aria-pressed={tool === id}
        onClick={() => dispatch(setDesk({ tool: tool === id ? undefined : id }))}><Icon size={18}/></button>)}
      <button aria-label={STRINGS.website.reset} title={STRINGS.website.reset} onClick={() => {
        dispatch(setDesk({ tool: undefined }));
        dispatch(publish(initial));
      }}><RotateCcw size={17}/></button>
    </div>
  </div>;
}
