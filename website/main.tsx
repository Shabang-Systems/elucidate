import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpRight, X } from "lucide-react";
import { releaseVersion as version } from "../package.json";
import { STRINGS } from "../src/assets/strings.js";
import { SHORTCUTS } from "../src/shotcuts.js";
import { Motion, poses } from "./animate";
import { Artwork, flower } from "./design";
import { Provider } from "react-redux";
import { store } from "../src/api/store";
import { Hero, firstSlide } from "./hero";
import { Constraints, lab } from "./constraints";
import shabang from "./shabang.png";
import "./site.css";

const s = STRINGS.website;
const repository = "https://github.com/Shabang-Systems/elucidate";
const dmg = `${repository}/releases/download/v${version}/Elucidate_${version}_aarch64.dmg`;
const actions = <div className="actions">
  <a href={dmg} className="primary" aria-label={`${s.download} ${version}`}>
    <svg aria-hidden="true" width="17" height="20" viewBox="0 0 20 24" fill="currentColor">
      <path d="M14.4.6c.2 1.5-.5 3-1.3 3.9-1 1.1-2.2 1.7-3.6 1.6 0-1.4.5-2.7 1.4-3.7A5.8 5.8 0 0 1 14.4.6ZM17.1 12.8c0 3.5 3 4.6 3 4.6-.5 1.6-1.3 3-2.3 4.4-1 1.3-2 2.1-3.5 2.1-1.4 0-2.1-.9-4-.9s-2.7.9-4.1.9c-1.4 0-2.6-1.3-3.5-2.6C.2 17.7-1.4 11.7 1.2 8.4 2.3 7 4 6.2 5.8 6.2c1.6 0 3.2 1.1 4.4 1.1 1.1 0 2.9-1.2 4.8-1.2 1.9 0 3.6.8 4.6 2.3-1.5 1-2.5 2.5-2.5 4.4Z"/>
    </svg>
    {s.platform} {version} <ArrowDownToLine aria-hidden size={16}/>
  </a>
  <a href="./manual.html" className="secondary">{s.docs}<ArrowUpRight aria-hidden size={17}/></a>
</div>;

function Playground() {
  const [slide, change] = useState(firstSlide);
  const [points, animate] = useState(poses);
  const [index, seek] = useState(0);
  const screen = useRef<HTMLDialogElement>(null);
  const player = STRINGS.player;
  const slides = [<Hero slide={slide}/>, <Provider store={flower}><Artwork preview/></Provider>, <Motion points={points}/>];
  const next = () => index < slides.length - 1 ? seek(index + 1) : screen.current?.close();
  const back = () => seek(Math.max(0, index - 1));
  return <>
    <div className="opening">
      <Hero slide={slide} actions={actions} change={change} present={() => { seek(0); screen.current?.showModal(); }}/>
    </div>
    <section className="design">
      <div><h2>{s.design}</h2><p>{s.designHint}</p></div>
      <Provider store={flower}><Artwork/></Provider>
    </section>
    <section className="animate" data-animation="true">
      <div><h2>{s.animate}</h2><p>{s.animation}</p></div>
      <Motion points={points} change={animate}/>
    </section>
    <section className="simulate" data-animation="true">
      <div><h2>{s.simulate}</h2><p>{s.constraint}</p></div>
      <Provider store={lab}><Constraints/></Provider>
    </section>
    <dialog ref={screen} aria-label={player.practice} onClose={() => seek(0)}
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
      <div className="tray transport">
        <button disabled={!index} aria-label={player.previous} onClick={back}><ArrowLeft size={17}/></button>
        <span className="px-2 text-sm tabular-nums">{index + 1} / {slides.length}</span>
        <button aria-label={index === slides.length - 1 ? player.exit : player.next} onClick={next}><ArrowRight size={17}/></button>
        <button aria-label={player.exit} onClick={() => screen.current?.close()}><X size={17}/></button>
      </div>
    </dialog>
  </>;
}

createRoot(document.getElementById("root")!).render(<Provider store={store}>
  <Playground/>
  <footer>
    <p>{s.freedom}</p>
    <h2>{s.free}</h2>
    {actions}
    <div className="colophon">
      <span>{STRINGS.tutorial.copyright}</span>
      <a href={repository + "/blob/main/LICENSE"}>{s.license}</a>
      <a href={repository}>{s.source}</a>
      <a className="ml-auto" href="https://shabang.io/">
        <img width="23" src={shabang} alt={s.company} />
      </a>
    </div>
  </footer>
</Provider>);
