import { zoomEffects } from "../api/cels/zoom";
import { objectEffects } from "../api/cels/object-effects";

export type Axis = "x" | "y" | "w" | "h";
type Sample = { val: string | number; fmla?: string };

// Emit formulas relative to the shape so a change of slide size or position
// in PowerPoint also moves the animation. Office samples complex exits.
export function axisSamples({preset, zoom, flight, show}: {
  preset?: string; zoom?: string; flight?: number; show?: boolean;
}, axis: Axis): Sample[] {
  const { id, subtype } = preset ? objectEffects[preset] : { id: 2, subtype: flight ?? 0 };
  const prefix = show ? "#ppt_" : "ppt_";
  const home = prefix+axis;
  const size = axis === "w" || axis === "h";
  const horizontal = axis === "x" || axis === "w";
  const active = horizontal ? subtype & 10 : subtype & 5;
  const extent = prefix+(horizontal ? "w" : "h");
  let away: string | number = home;
  if (id === 15 && !size) {
    if (show) {
      const angle = "(-2*pi*(1-$))";
      const offset = horizontal ? `cos${angle}*-#ppt_x-sin${angle}*(1-#ppt_y)`
        : `sin${angle}*-#ppt_x+cos${angle}*(1-#ppt_y)`;
      return [{val:0, fmla:`${home}+(${offset})*(1-$)`},{val:1}];
    }
    return Array.from({length:21}, (_,i) => {
      const t = i/20, cos = Math.cos(t*2*Math.PI).toFixed(4), sin = Math.sin(t*2*Math.PI).toFixed(4);
      const offset = horizontal ? `ppt_x*${cos}+(1-ppt_y)*${sin}` : `ppt_x*${sin}-(1-ppt_y)*${cos}`;
      return {val: i ? `${home}+-${t}*(${offset})` : home};
    });
  }
  if (id === 19 && active) {
    if (show) return [{val:0, fmla:home+"*sin(2.5*pi*$)"},{val:1}];
    return Array.from({length:21}, (_,i) => {
      const factor = Math.round(100*Math.cos(i*Math.PI/8))/100;
      return {val: factor ? factor+"*"+home : 0};
    });
  }
  const minus = subtype & (horizontal ? 8 : 1);
  if (zoom) {
    const spec = zoomEffects[zoom];
    const factor = spec.expression.replace(/ppt_/g, prefix);
    if (axis === "y" && spec.origin === "bottom") away = "1+" + factor + "*" + prefix + "h/2";
    else if (!size) away = .5;
    else away = spec.scale ? factor + "*" + home : 0;
  } else if (size && (active || id === 15)) away = 0;
  else if (active && (id === 7 || id === 2)) away = (minus ? "0-" : "1+")+extent+"/2";
  else if (active && subtype !== 5 && subtype !== 10) {
    away = home+(minus ? "-" : "+")+extent+(id === 12 ? "*1.125" : "/2");
  }
  return (show ? [away,home] : [home,away]).map(val => ({val}));
}
