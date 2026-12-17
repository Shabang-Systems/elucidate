import { isTauri } from "@tauri-apps/api/core";
import { HashRouter, Route, Routes } from "react-router";
import Welcome from "./views/Welcome";
import { useAppSelector, useAppDispatch } from "./api/store";
import { choosing } from "./api/workspace";
import { STRINGS } from "./assets/strings.js";
import Editor from "./views/Editor";
import "./App.css";

function App() {
  const { path, failed } = useAppSelector(state => state.workspace);
  const dispatch = useAppDispatch();
  if (path === undefined) return null;
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={isTauri() && !path ? <Welcome /> : <Editor />} />
        <Route path="/welcome" element={<Welcome />} />
      </Routes>
      {failed && <button role="alert" className="fixed left-1/2 top-10 z-50 -translate-x-1/2 rounded-lg border border-tray-edge bg-tray px-3 py-2 text-xs text-crimson shadow-tray" onClick={() => dispatch(choosing(false))}>{STRINGS.files.error}</button>}
      {isTauri() && navigator.platform.startsWith("Mac") && (
        <div data-tauri-drag-region className="fixed inset-x-0 top-0 h-8" />
      )}
    </HashRouter>
  );
}

export default App;
