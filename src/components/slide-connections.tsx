import { createPortal } from "react-dom";
import { createNextState } from "@reduxjs/toolkit";
import { SlideMarker, SlidePort, Wire } from "./slide-wire";
import { useEffect, useMemo, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { routeMarkers, toggleMarker } from "../api/slide-route";
import { entrance, type SlideLink } from "../api/animation";
import { animate, selectAnimation, setDesk } from "../api/cels/studio";
import { snapLink } from "../api/cels/links";
import { clearObjectFocus, type Camera } from "../api/slides";
import { store, useAppDispatch, useAppSelector } from "../api/store";
import { slideAt, type Point } from "../api/scene";
import { SHORTCUTS } from "../shotcuts.js";
import { TransitionPanel } from "./cels/transition-panel";
import type { Item } from "./scene";

type Drag = { from: Item; start: Point; target?: Item; point: Point };
const ports = (s: Item) => [
  { x: s.x - 9, y: s.y + s.height/2 }, { x: s.x + s.width + 9, y: s.y + s.height/2 },
];
const center = (s: Item) => ({ x: s.x + s.width/2, y: s.y + s.height/2 });
function nearest(s: Item, p: Point) {
  const distance = (a: Point) => Math.hypot(a.x-p.x, a.y-p.y);
  // Stacked slides can still route across the short gap without extra drag handles.
  const edges = [...ports(s), { x: s.x + s.width/2, y: s.y - 9 }, { x: s.x + s.width/2, y: s.y + s.height + 9 }];
  return edges.reduce((a,b) => distance(a) < distance(b) ? a : b);
}

type ConnectionProps = {
  items: Item[];
  camera: Camera;
  interactive: boolean;
  moving?: { id: string; origin: Point };
};

export function SlideConnections({ items, camera: { x,y,zoom }, interactive, moving }: ConnectionProps) {
  const dispatch = useAppDispatch();
  const data = useAppSelector(selectAnimation);
  const { start, ends } = useAppSelector(state => routeMarkers(state.slides.order, data));
  // A lone mark hugs the title. Hover reveals the other choice farther out.
  const flags = (slide: Item) => {
    const first = start === slide.id && !ends.includes(slide.id);
    return [0, 1].map(i => ({
      x: slide.x + (slide.x < 44 ? 12 : -12) + (i === Number(!first) ? 0 : slide.x < 44 ? 21 : -21),
      y: slide.y + (slide.x < 44 || slide.y < 26 ? 14 : -15.5),
    }));
  };
  const flagAt = (slide: Item, point: Point) =>
    flags(slide).findIndex(p => Math.hypot(point.x - p.x, point.y - p.y) <= 10.5);
  const all = useAppSelector(state => state.studio.showLinks);
  const [inspected, inspect] = useState<string>();
  const [hover, setHover] = useState<string>();
  const [lastSlide, rememberSlide] = useState<string>();
  const [drag, setDrag] = useState<Drag>();
  const slides = useMemo(() => new Map(items.filter(s => s.kind === "slide").map(s => {
    // Overlay controls live in screen space, outside the artwork's drag transform.
    const origin = moving?.id === s.id ? moving.origin : s;
    return [s.id, {
      ...s, x: x+origin.x*zoom, y: y+origin.y*zoom, width: s.width*zoom, height: s.height*zoom,
    }];
  })), [items,x,y,zoom,moving]);
  const links = Object.entries(data.slideLinks ?? {});
  useHotkeys(SHORTCUTS.views.editor.cancelPlacement, () => setDrag(undefined), { enabled: !!drag });
  useEffect(() => {
    if (!interactive) { inspect(undefined); setHover(undefined); setDrag(undefined); return; }
    const track = (e: PointerEvent) => {
      if (e.buttons) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest("[data-route], [data-port]")) return;
      const hit = el?.closest("[data-slide]")?.getAttribute("data-slide");
      let body = el?.closest("[data-surface]")?.getAttribute("data-surface");
      if (!hit && !body && el?.closest("[data-object]")) {
        body = slideAt(store.getState().slides, { x: (e.clientX - x) / zoom, y: (e.clientY - y) / zoom });
      }
      // Wires belong to the last slide. Ports only follow a live border hit.
      const id = hit || body;
      if (id) {
        rememberSlide(id);
        return setHover(hit ?? undefined);
      }
      setHover(old => {
        const box = old && slides.get(old);
        if (!box) return;
        const dx = e.clientX-box.x, dy = e.clientY-box.y;
        if (dx >= -50 && dx <= box.width+26 && dy >= -32 && dy <= box.height+26 &&
            Math.min(dx,dy,box.width-dx,box.height-dy) <= 10) return old;
      });
    };
    const clear = () => setHover(undefined);
    window.addEventListener("pointermove",track);
    window.addEventListener("pointerover",track);
    document.documentElement.addEventListener("pointerleave",clear);
    return () => {
      window.removeEventListener("pointermove",track);
      window.removeEventListener("pointerover",track);
      document.documentElement.removeEventListener("pointerleave",clear);
    };
  },[slides, interactive, x, y, zoom]);
  const endpoints = ({ from, to }: SlideLink) => {
    const source = slides.get(from), destination = slides.get(to);
    if (!source || !destination) return;
    return { a: nearest(source, center(destination)), b: nearest(destination, center(source)) };
  };
  const connect = (from: string, to: string) => {
    if (links.some(([,edge]) => edge.from === from && edge.to === to)) return;
    const id = crypto.randomUUID();
    dispatch(animate(createNextState(data, next => {
      (next.slideLinks ??= {})[id] = { from,to,automatic:false,delay:0 };
      entrance(next,id).changes[to] = { timing:{ ease:"ease", duration:0.6 } };
    })));
  };
  const mark = (id: string, i: number) => dispatch(animate(createNextState(data,next => {
    toggleMarker(next, id, i ? "end" : "start");
  })));
  const active = interactive && hover && slides.get(hover);
  const owner = moving?.id ?? lastSlide;
  const route = inspected && data.slideLinks?.[inspected];
  const wire = route && endpoints(route);
  return <>
  <svg className="pointer-events-none absolute inset-0 size-full"
    onPointerMove={e => {
      if (!drag) return;
      const point = { x:e.clientX,y:e.clientY };
      setDrag({ ...drag, point, target:snapLink(slides.values(),point,18,drag.from.id) });
    }}
    onPointerUp={e => {
      if (!drag) return;
      const target = snapLink(slides.values(),{ x:e.clientX,y:e.clientY },18,drag.from.id);
      setDrag(undefined);
      const flag = flagAt(drag.from, {x:e.clientX,y:e.clientY});
      if (flag >= 0) mark(drag.from.id,flag);
      else if (target) connect(drag.from.id,target.id);
    }} onLostPointerCapture={() => setDrag(undefined)} onPointerCancel={() => setDrag(undefined)}>
    {links.map(([id,link]) => {
      const related = inspected === id || owner === link.from || owner === link.to;
      if (!all && !related) return null;
      const points = endpoints(link);
      return points && <Wire key={id} {...points}
        active={related} open={interactive ? () => {
          dispatch(clearObjectFocus());
          inspect(id);
        } : undefined} />;
    })}
    {active && <g data-port="">
      {!drag && ports(active).map((p,i) => <SlidePort key={i} at={p} begin={e => {
        e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId);
        setDrag({from:active,start:p,point:p});
      }} />)}
    </g>}
    {Array.from(slides.values(), slide => {
      const visible = active === slide;
      if (!visible && start !== slide.id && !ends.includes(slide.id)) return null;
      return <g key={slide.id} data-port="" onPointerEnter={() => { if (!drag) { rememberSlide(slide.id); setHover(slide.id); } }}>
        {[false, true].map((finish, i) => {
          const marked = i ? ends.includes(slide.id) : start === slide.id;
          if (!visible && !marked) return null;
          const pinned = i ? data.ends?.includes(slide.id) : data.start === slide.id;
          return <SlideMarker key={i} at={flags(slide)[i]} finish={finish} marked={marked}
            automatic={marked && !pinned} interactive={interactive}
            targeted={drag?.from.id === slide.id && flagAt(slide, drag.point) === i}
            onClick={() => mark(slide.id, i)} />;
        })}
      </g>;
    })}
    {drag && <Wire a={drag.start} b={drag.target ? nearest(drag.target,drag.start) : drag.point} active />}
  </svg>
  {inspected && route && wire && createPortal(<TransitionPanel key={inspected} at={1}
    anchor={{ id: inspected, x: (wire.a.x + wire.b.x)/2, y: (wire.a.y + wire.b.y)/2,
      dismiss: () => inspect(undefined),
      animate: () => {
        inspect(undefined);
        dispatch(setDesk({ enabled:true, slide:route.to, link:inspected, endpoint:1, progress:undefined, playing:false,
          inspect:undefined, tool:undefined, focused:false, turnSheet:false }));
      } }} />, document.body)}
  </>;
}
