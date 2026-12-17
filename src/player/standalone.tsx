import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { store } from "../api/store";
import { restoreScene } from "../api/slides";
import { publish, setDesk } from "../api/cels/studio";
import { embeddedAssets } from "../api/media/assets";
import { Player } from "./player";
import type { Scene } from "../api/scene";
import "../App.css";

const data: { deck: Scene; file?: string; assets: Record<string,string> } = JSON.parse(document.getElementById("deck")!.textContent!);
for (const [src, url] of Object.entries(data.assets)) embeddedAssets.set(src, url);
store.dispatch(publish(data.deck));
store.dispatch(restoreScene(data.deck));
store.dispatch(setDesk({ enabled: true }));
createRoot(document.getElementById("root")!).render(<Provider store={store}><Player deck={data.deck} file={data.file ?? decodeURIComponent(location.pathname.split("/").pop() ?? "")}/></Provider>);
