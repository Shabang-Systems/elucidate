import type { Action } from "./use-show";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Scene } from "../api/scene";
import { STRINGS } from "../assets/strings.js";
import { Stage } from "./stage";
import { beginning } from "./sequence";

const s = STRINGS.player;

export const SlideList = memo(function SlideList({ deck, current, send, defaultOpen = false }: {
  deck: Scene; current: string; send: (command: Action) => void; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const list = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(new Set<string>());
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-current="page"]')?.scrollIntoView({block: "nearest"});
  }, [open, current]);
  useEffect(() => {
    if (!open || !list.current) return;
    const view = list.current.ownerDocument.defaultView!;
    const observer = new view.IntersectionObserver(entries => {
      setVisible(previous => {
        const next = new Set(previous);
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.slide!;
          if (entry.isIntersecting) next.add(id);
          else next.delete(id);
        }
        return next;
      });
    }, { root: list.current, rootMargin: "100px" });
    for (const row of list.current.children) observer.observe(row);
    return () => observer.disconnect();
  }, [open, deck.order]);
  const cues = useMemo(() => deck.order.map(owner => ({ ...beginning(deck), owner })), [deck]);
  const label = open ? s.hideSlides : s.showSlides;
  return <nav aria-label={s.slides} className={`flex shrink-0 flex-col pt-10 text-xs ${open ? "w-[clamp(120px,16vw,192px)] border-r border-tray-edge" : "w-10"}`}>
    <button type="button" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen(!open)}
      className="ml-2 grid size-8 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-tool-hover">
      {open ? <PanelLeftClose size={16}/> : <PanelLeftOpen size={16}/>}
    </button>
    {open && <div ref={list} className="mt-1 overflow-y-auto overscroll-contain px-2 pb-3">
      {deck.order.map((id, index) => {
        const slide = deck.slides[id];
        return <button key={id} data-slide={id} aria-current={current === id ? "page" : undefined}
          onClick={() => send({ jump: id })} className="group mb-1 block w-full cursor-pointer rounded-md p-2 text-left text-control-muted hover:bg-tool-hover aria-[current=page]:text-tool-active">
          <span className="pointer-events-none block overflow-hidden rounded-sm bg-tray ring-1 ring-tray-edge group-aria-[current=page]:ring-2 group-aria-[current=page]:ring-tool-active"
            style={{aspectRatio: slide.width / slide.height}} aria-hidden="true">
            {visible.has(id) && <Stage deck={deck} cue={cues[index]}/>}
          </span>
          <span className="mt-1.5 flex gap-2 font-medium"><span className="tabular-nums">{index+1}</span>
            <span className="truncate">{slide.name || STRINGS.editor.slide}</span></span>
        </button>;
      })}
    </div>}
  </nav>;
});
