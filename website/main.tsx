import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpRight, MousePointer2, Play, X } from "lucide-react";
import { version } from "../package.json";
import { STRINGS } from "../src/assets/strings.js";
import { SHORTCUTS } from "../src/shotcuts.js";
import { Motion, poses } from "./animate";
import { Poster, Selection, Star, original } from "./design";
import { Pulley } from "./simulate";
import shabang from "./shabang.png";
import "./site.css";

const s = STRINGS.website;
const repository = "https://github.com/Shabang-Systems/elucidate";
const dmg = `${repository}/releases/download/v${version}/Elucidate_${version}_aarch64.dmg`;
const actions = <div className="actions flex flex-wrap items-center justify-center gap-3">
  <a href={dmg} className="primary" aria-label={`${s.download} ${version}`}>
    <svg aria-hidden="true" width="17" height="20" viewBox="0 0 20 24" fill="currentColor">
      <path d="M14.4.6c.2 1.5-.5 3-1.3 3.9-1 1.1-2.2 1.7-3.6 1.6 0-1.4.5-2.7 1.4-3.7A5.8 5.8 0 0 1 14.4.6ZM17.1 12.8c0 3.5 3 4.6 3 4.6-.5 1.6-1.3 3-2.3 4.4-1 1.3-2 2.1-3.5 2.1-1.4 0-2.1-.9-4-.9s-2.7.9-4.1.9c-1.4 0-2.6-1.3-3.5-2.6C.2 17.7-1.4 11.7 1.2 8.4 2.3 7 4 6.2 5.8 6.2c1.6 0 3.2 1.1 4.4 1.1 1.1 0 2.9-1.2 4.8-1.2 1.9 0 3.6.8 4.6 2.3-1.5 1-2.5 2.5-2.5 4.4Z"/>
    </svg>
    {s.platform} {version} <ArrowDownToLine aria-hidden size={16}/>
  </a>
  <a href="./manual.html" className="secondary">{s.docs}<ArrowUpRight aria-hidden size={17}/></a>
</div>;

const intro = <header className="intro relative grid justify-items-center text-center">
  <h1 className="flex items-center gap-[.375em] font-semibold tracking-tight">
    <span className="size-[.5em] bg-ocean motion-safe:animate-[square-in_550ms_ease-out_both]" />
    <span className="motion-safe:animate-[word-in_500ms_280ms_ease-out_both]">{STRINGS.files.name}</span>
  </h1>
  <p className="tagline motion-safe:animate-[rise_500ms_760ms_ease-out_both]">{s.tagline}</p>
  <div className="motion-safe:animate-[rise_450ms_960ms_ease-out_both]">{actions}</div>
  <svg className="flight" viewBox="0 0 330 340" aria-hidden="true">
    <path d="M-20 331 Q25 74 245 92" stroke="#b9314f" strokeDasharray="5 5" strokeWidth="1.5" fill="none"/>
    <path d="m78 116 13 2 -2 13" stroke="#b9314f" strokeWidth="2" fill="none"/>
    <circle cx="3" cy="246" r="58" fill="#3e7cb1" opacity=".06"/>
    <circle cx="69" cy="138" r="58" fill="#3e7cb1" opacity=".18"/>
    <circle className="ball" cx="245" cy="92" r="58" fill="#3e7cb1"/>
  </svg>
  <svg className="selected" viewBox="-130 -130 260 260" aria-hidden="true">
    <g transform="rotate(14)" fill="#a0eec0"><Star/><Selection radius={80}/></g>
    <MousePointer2 x="44" y="63" size={42} fill="#0d1821" stroke="white" strokeWidth={1.3}/>
  </svg>
</header>;

function Playground() {
  const [pieces, design] = useState(original);
  const [points, animate] = useState(poses);
  const [offset, pull] = useState(76);
  const [index, seek] = useState(0);
  const screen = useRef<HTMLDialogElement>(null);
  const player = STRINGS.player;
  const slides = [<Poster pieces={pieces}/>, <Motion points={points}/>, <Pulley offset={offset} pull={pull}/>];
  const next = () => index < slides.length - 1 ? seek(index + 1) : screen.current?.close();
  const back = () => seek(Math.max(0, index - 1));
  return <>
    <section className="artboard relative mx-auto motion-safe:animate-[rise_600ms_1100ms_ease-out_both]">
      <div className="label flex items-center justify-between"><strong>{s.design}</strong>{s.designHint}</div>
      <Poster pieces={pieces} change={design} />
    </section>
    <section className="feature" data-animation="true">
      <div>
        <strong>{s.animate}</strong>
        <h2>{s.onion}</h2>
        <p>{s.animation}</p>
      </div>
      <div className="relative"><Motion points={points} change={animate}/></div>
    </section>
    <section className="feature">
      <div className="sm:order-last">
        <strong>{s.simulate}</strong>
        <h2>{s.pulley}</h2>
        <p>{s.constraint}</p>
      </div>
      <div><Pulley offset={offset} pull={pull}/></div>
    </section>
    <section className="present text-center">
      <strong>{s.present}</strong>
      <h2>{s.ready}</h2>
      <p>{s.playback}</p>
      <button className="primary" onClick={() => { seek(0); screen.current?.showModal(); }}>
        <Play size={16} fill="currentColor"/>{s.show}
      </button>
    </section>
    <dialog ref={screen} aria-label={s.present} onClose={() => seek(0)}
      onKeyDown={event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || event.repeat) return;
        const key = event.key.toLowerCase();
        if (key === "enter" || key === " ") return;
        if (SHORTCUTS.views.player.next.some(k => k === key)) next();
        else if (SHORTCUTS.views.player.previous.some(k => k === key)) back();
        else return;
        event.preventDefault();
      }}>
      <div className="stage" onClick={event => { if (!(event.target as Element).closest(".draggable")) next(); }}>
        {slides[index]}
      </div>
      <div className="tools">
        <button disabled={!index} aria-label={player.previous} onClick={back}><ArrowLeft size={17}/></button>
        <span className="px-2 text-sm tabular-nums">{index + 1} / {slides.length}</span>
        <button aria-label={index === slides.length - 1 ? player.exit : player.next} onClick={next}><ArrowRight size={17}/></button>
        <button aria-label={player.exit} onClick={() => screen.current?.close()}><X size={17}/></button>
      </div>
    </dialog>
  </>;
}

createRoot(document.getElementById("root")!).render(<>
  {intro}
  <Playground/>
  <footer className="text-center">
    <p>{s.freedom}</p>
    <h2>{s.free}</h2>
    {actions}
    <div className="colophon flex flex-wrap items-center gap-5">
      <span>{STRINGS.tutorial.copyright}</span>
      <a href={repository + "/blob/main/LICENSE"}>{s.license}</a>
      <a href={repository}>{s.source}</a>
      <span className="ml-auto inline-flex items-center gap-2 font-semibold text-ink">
        <img width="23" src={shabang} alt="" />{s.company}
      </span>
    </div>
  </footer>
</>);
