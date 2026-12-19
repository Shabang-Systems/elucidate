// Run with Bun after changing the MathJax packages in entry.js.
import "./entry.js";
import { TeX } from "mathjax-full/js/input/tex.js";

const input = new TeX({ packages: ["base", "ams", "physics", "color", "newcommand", "enclose", "cancel"] });
const commands = new Set();
for (const { item } of input.configuration.handlers.get("macro")._configuration) {
  for (const key of item.map.keys()) {
    const name = key.replace(/^\\/, "");
    if (/^[a-z]+$/i.test(name)) commands.add(name);
  }
}
await Bun.write(import.meta.dir + "/commands.json", JSON.stringify([...commands].sort()) + "\n");
