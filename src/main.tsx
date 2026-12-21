import { invoke } from "@tauri-apps/api/core";
import React from "react";
import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";
import { renderingPreview, store } from "./api/store";
import "./api/menu";
import { HashRouter } from "react-router";
import App from "./App";

if (renderingPreview) {
  void import("./player/frames/preview").then(module => module.renderPreview())
    .then(preview => invoke("finish_render", { preview, error: null }))
    .catch(error => invoke("finish_render", { preview: null, error: String(error) }));
} else ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
        <Provider store={store}>
            <HashRouter><App /></HashRouter>
        </Provider>
    </React.StrictMode>,
);
