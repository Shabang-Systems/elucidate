import React from "react";
import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";
import { store } from "./api/store";
import "./api/menu";
import { HashRouter } from "react-router";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
        <Provider store={store}>
            <HashRouter><App /></HashRouter>
        </Provider>
    </React.StrictMode>,
);
