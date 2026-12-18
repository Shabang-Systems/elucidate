import { STRINGS } from "../assets/strings.js";
import react from "../../node_modules/react/LICENSE?raw";
import hotkeys from "../../node_modules/react-hotkeys-hook/LICENSE?raw";
import redux from "../../node_modules/redux/LICENSE.md?raw";
import toolkit from "../../node_modules/@reduxjs/toolkit/LICENSE?raw";
import thunk from "../../node_modules/redux-thunk/LICENSE.md?raw";
import immer from "../../node_modules/immer/LICENSE?raw";
import reselect from "../../node_modules/reselect/LICENSE?raw";
import tauri from "../../node_modules/@tauri-apps/api/LICENSE-MIT?raw";
import tailwind from "../../node_modules/tailwindcss/LICENSE?raw";
import lucide from "../../node_modules/lucide-react/LICENSE?raw";
import muxer from "../../vendor/export/mp4-muxer.LICENSE?raw";
import paper from "../../vendor/paper/LICENSE.txt?raw";
import pathkit from "../../vendor/pathkit/LICENSE?raw";
import apache from "../../vendor/mathjax/LICENSE?raw";
import cmaps from "../../vendor/pdfjs/cmaps/LICENSE?raw";
import foxit from "../../vendor/pdfjs/standard_fonts/LICENSE_FOXIT?raw";
import liberation from "../../vendor/pdfjs/standard_fonts/LICENSE_LIBERATION?raw";
import carlito from "../../vendor/carlito/LICENSE?raw";

// Packages with identical notices share one copy. Keep attribution outside
// the deck data so it never appears on a slide or in a recording.
const licenses = { react, hotkeys, redux, toolkit, thunk, immer, reselect, tauri,
  tailwind, lucide, muxer, paper, pathkit, apache, cmaps, foxit, liberation, carlito };
const source = STRINGS.playerSource;
export const notices = Object.entries(licenses).map(([key, text]) => {
  const description = source.licenses[key as keyof typeof licenses];
  const body = description + "\n\n" + text.trim();
  if (/<!--|--!?>/.test(body)) throw new Error("invalid_license_comment");
  return `<!--\n${body}\n-->`;
}).join("\n\n");
