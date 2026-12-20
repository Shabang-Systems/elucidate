// Run only when the artwork changes. Normal builds use the checked-in PNGs.
import { webkit } from "playwright-core@1.66.0";
import { renderToStaticMarkup } from "react-dom/server";
import { STRINGS } from "../src/assets/strings.js";
import { Wire } from "../src/components/slide-wire";
import { bundle } from "../src-tauri/tauri.conf.json";

const { background, windowSize, appPosition: app, applicationFolderPosition: folder } = bundle.macOS.dmg;
const font = await Bun.file("src/assets/fonts/Switzer-Variable.woff2").bytes();
const artwork = renderToStaticMarkup(
  <svg {...windowSize} style={{ background: "#f8fafc", color: "#3E7CB1" }}>
    <text x={windowSize.width / 2} y={78} textAnchor="middle" fontFamily="Switzer" fontSize={26}
      fontWeight={620} letterSpacing={-.7} fill="#0D1821">{STRINGS.installer}</text>
    <g transform={`translate(${(app.x + folder.x) / 2} ${app.y}) scale(3)`}>
      <Wire a={{ x: -23, y: 0 }} b={{ x: 23, y: 0 }} active />
    </g>
  </svg>,
);

const browser = await webkit.launch();
try {
  for (const scale of [1, 2]) {
    const page = await browser.newPage({ viewport: windowSize, deviceScaleFactor: scale });
    await page.setContent(`<style>body{margin:0}@font-face{font-family:Switzer;font-weight:100 900;src:url(data:font/woff2;base64,${font.toBase64()})}</style>${artwork}`);
    await page.evaluate(() => document.fonts.ready);
    const path = scale === 1 ? background : background.replace(".png", "@2x.png");
    await page.screenshot({ path: "src-tauri/" + path });
  }
} finally {
  await browser.close();
}
