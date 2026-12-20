import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildStage } from "./build-stage.mjs";

// Only the slide has green. It must never leak through the black box or
// through opaque red letters that turn blue, including outside the box.
const style = { fill:"#FF0000", stroke:"#000000", strokeWidth:0, typography:{
  font:"Arial", face:"bold", size:100, align:"left", vertical:"middle", lineHeight:120,
  casing:"normal", underline:false, strikethrough:false,
} };
const items = ["boxed","plain"].map((id, i) => ({
  id, x:0, y:i * 150, width:400, height:150, content:{kind:"text", text:"Hello"},
  style:i ? style : { ...style, background:"#000000" },
}));
const change = { style:{fill:"#0000FF"}, timing:{ease:"linear",duration:1} };
const step = {
  duration:1, changes:{boxed:change, plain:change}, connect:[], disconnect:[],
  morphs:items.map(({id}) => ({from:id, to:id, mode:"move", matching:"position", unit:"word"})),
};
const slide = { id:"s", name:null, x:0, y:0, width:400, height:300, background:"#00FF00", items };
const animation = { sequences:{s:[{id:"k",name:"",automatic:false,delay:0}]}, transitions:{k:step}, introduced:{}, handles:[] };
const engine = process.argv[2] ?? "webkit";
const playwright = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const browser = await playwright[engine].launch({ executablePath: process.env.BROWSER_PATH });
const outDir = await mkdtemp(join(tmpdir(), "elucidate-blending-"));
try {
  await buildStage(outDir);
  const page = await browser.newPage({ viewport:{width:400,height:300} });
  await page.route("http://localhost/**", route =>
    route.fulfill({path:join(outDir, new URL(route.request().url()).pathname.slice(1) || "index.html")}));
  await page.goto("http://localhost/");
  await page.evaluate(payload => window.loadDeck({payload}), {type:"importSlides", pages:[slide], animation});
  for (const t of [0,.25,.5,.75,1]) {
    await page.evaluate(t => window.renderFrame([0,1,1,t]), t);
    const rgb = execFileSync("ffmpeg", ["-v","error","-i","-","-f","rawvideo","-pix_fmt","rgb24","-"],
      { input:await page.screenshot() });
    const ink = [0,0];
    for (let i = 0; i < rgb.length; i += 3) {
      const row = Number(i >= rgb.length / 2);
      if (!row) assert.equal(rgb[i+1], 0, `Box leaked at ${t}`);
      if (rgb[i+1] === 0 && Math.abs(rgb[i] - 255*(1-t)) <= 1 && Math.abs(rgb[i+2] - 255*t) <= 1) ink[row]++;
    }
    assert(ink.every(count => count > 1000), `Expected opaque letters at ${t}, got ${ink} pixels`);
  }
} finally {
  await browser.close();
  await rm(outDir,{recursive:true,force:true});
}
