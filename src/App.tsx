import { tutorialCommand } from "./api/tool-menu";
import { DeckFonts } from "./components/deck-fonts";
import { StorageAlert } from "./components/storage-alert";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { ExportOptions } from "./components/export-options";
import { Preview } from "./player/preview";
import { DesktopPresenter } from "./player/desktop";
import { isTauri } from "@tauri-apps/api/core";
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from "react-router";
import Welcome from "./views/Welcome";
import { useAppSelector, useAppDispatch } from "./api/store";
import { deckName, importing, choosing, exporting, present } from "./api/workspace";
import { STRINGS } from "./assets/strings.js";
import Editor from "./views/Editor";
import "./App.css";

const Tutorial = lazy(() => import("./views/Tutorial"));
const seen = "elucidate.tutorial.v1";

function App() {
  const { path, failed, importing: load, format, presenting, exporting: status } = useAppSelector(state => state.workspace);
  const dispatch = useAppDispatch();
  const deck = useAppSelector(state => presenting ? state.studio.base : undefined);
  const exit = useCallback(() => { dispatch(present(null)); }, [dispatch]);
  const navigate = useNavigate();
  const { pathname, key, state } = useLocation();
  const [launch] = useState(() => {
    try {
      return { key, first: !localStorage.getItem(seen) };
    } catch {
      return { key, first: false };
    }
  });
  const workspace = pathname === "/" || pathname === "/welcome";
  const tour = pathname === "/welcome" ? "/welcome/tutorial" : "/tutorial";
  useEffect(() => {
    if (!workspace) return;
    const open = (event: Event) => {
      if (!(event instanceof CustomEvent)) void navigate(tour, { replace: true, state: { inDeck: !!path } });
    };
    window.addEventListener(tutorialCommand, open);
    return () => window.removeEventListener(tutorialCommand, open);
  }, [navigate, tour, workspace, path]);
  if (path === undefined) return null;
  // A restored tutorial URL belongs to the previous session. Only a new
  // navigation from View should reopen it after the first launch.
  const initial = key === launch.key;
  if (initial && workspace && launch.first && !path) return <Navigate replace to={tour} />;
  // Opening a presentation from Home takes precedence over the tutorial.
  const tutorial = <Route path="tutorial" element={(initial && !launch.first) || (path && !state?.inDeck)
    ? <Navigate replace to=".." />
    : <Suspense fallback={<div className="fixed inset-0 z-50 bg-canvas" />}><Tutorial seen={seen} /></Suspense>} />;
  return (
    <>
      <Routes>
        <Route path="/" element={<>
          <DeckFonts key={path} check={isTauri() && !!path && !failed && pathname === "/" && load !== "busy" && !presenting} />
          {isTauri() && !path ? <Welcome /> : deck?.order.length ? <Preview deck={deck} onExit={exit}/> : <Editor />}
          {isTauri() && navigator.platform.startsWith("Mac") && (
            <header data-tauri-drag-region className={`fixed inset-x-px top-0 flex h-8 select-none items-center bg-canvas pl-[83px] pr-4 ${path ? "border-b-[0.5px] border-tray-edge/60" : ""}`}>
              {path && <span className="pointer-events-none truncate text-[13px] font-semibold leading-none text-control-muted">
                {deckName(path)}
              </span>}
            </header>
          )}
          <Outlet />
        </>}>{tutorial}</Route>
        <Route path="/presenter" element={<DesktopPresenter />} />
        <Route path="/welcome" element={<><Welcome /><Outlet /></>}>{tutorial}</Route>
      </Routes>
      {format && <ExportOptions format={format}/>}
      {load === "busy" && <div className="fixed inset-0 z-50 grid cursor-progress place-items-center bg-canvas/50"><progress className="w-36 accent-ocean" aria-label={STRINGS.media.loading}/></div>}
      {load === "failed" && <button role="alert" className="fixed left-1/2 top-10 z-50 -translate-x-1/2 rounded-lg border border-tray-edge bg-tray px-3 py-2 text-xs text-crimson shadow-tray" onClick={() => dispatch(importing("idle"))}>{STRINGS.files.importError}</button>}
      {status === "busy" && <span role="progressbar" aria-label={STRINGS.player.export}
        className="pointer-events-none fixed right-4 top-12 z-50 size-3.5 animate-spin rounded-full border-[1.5px] border-tray-edge border-t-tool-active"/>}
      {status === "failed" && <button role="alert" className="fixed left-1/2 top-10 z-50 -translate-x-1/2 rounded-lg border border-tray-edge bg-tray px-3 py-2 text-xs text-crimson shadow-tray" onClick={() => dispatch(exporting("idle"))}>{STRINGS.player.failed}</button>}
      {failed && <StorageAlert issue={failed} dismiss={() => dispatch(choosing(false))}/>}
    </>
  );
}

export default App;
