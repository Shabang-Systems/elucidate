import { isTauri } from "@tauri-apps/api/core";
import { HashRouter, Route, Routes } from "react-router";
import Editor from "./views/Editor";
import "./App.css";

function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Editor />} />
      </Routes>
      {isTauri() && navigator.platform.startsWith("Mac") && (
        <div data-tauri-drag-region className="fixed inset-x-0 top-0 h-8" />
      )}
    </HashRouter>
  );
}

export default App;
