import { hueChannels, hueRange } from "../cels/hue";
import { svgColor } from "./svg-style";
import { num, percentage } from "./xml";

function clamp(value:number) {
  return Math.min(1,Math.max(0,value));
}

function linear(value:number) {
  return value <= .04045 ? value/12.92 : ((value+.055)/1.055)**2.4;
}

function srgb(value:number) {
  return value <= .0031308 ? 12.92*value : 1.055*value**(1/2.4)-.055;
}

function hslChannels(hue:number, saturation:number, light:number) {
  const spread = Math.min(light,1-light)*saturation;
  return hueChannels(hue,light-spread,light+spread);
}

function adjust(key:string, current:number, value:number) {
  if (key.endsWith("Off")) return current+value;
  if (key.endsWith("Mod")) return current*value;
  return value;
}

const channels = ["red","green","blue"];

// DrawingML channel operations use linear light. Hue, saturation and
// luminance instead act on the displayed color. Keep precision until the
// final paint, including for successive modifiers on a gradient stop.
export function drawingColor(color:Element, scheme:ReadonlyMap<string,string>, fallback:string) {
  let rgb: number[], alpha = 1;
  let hsl: [number,number,number] | undefined;
  if (color.localName === "scrgbClr") {
    rgb = ["r","g","b"].map(key=>srgb(clamp(percentage(color,key,NaN))));
  } else if (color.localName === "hslClr") {
    hsl = [num(color,"hue",NaN)/60000,clamp(percentage(color,"sat",NaN)),clamp(percentage(color,"lum",NaN))];
    rgb = hslChannels(...hsl);
  } else {
    const value = color.getAttribute("lastClr") ?? color.getAttribute("val");
    if (!value) return fallback;
    let hex = value === "phClr" ? fallback.slice(1) : scheme.get(value) ?? value;
    if (color.localName === "prstClr") {
      const name = value.replace(/^dk(?=[A-Z])/,"dark").replace(/^lt(?=[A-Z])/,"light")
        .replace(/^med(?=[A-Z])/,"medium").toLowerCase();
      if (!/^[a-z]+$/.test(name)) return fallback;
      hex = svgColor(name,1,"")?.slice(1) ?? "";
    }
    if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) return fallback;
    if (!color.children.length) return "#" + hex.toUpperCase();
    rgb = hex.match(/../g)!.map(n=>parseInt(n,16)/255);
    if (rgb.length===4) alpha = rgb.pop()!;
  }
  if (!rgb.every(Number.isFinite)) return fallback;
  for (const transform of color.children) {
    const key = transform.localName;
    const amount = percentage(transform,"val",NaN);
    if (!Number.isFinite(amount) && !["comp","inv","gray","gamma","invGamma"].includes(key)) continue;
    if (/^alpha(Mod|Off)?$/.test(key)) {
      alpha = clamp(adjust(key,alpha,amount));
      continue;
    }
    if (key==="comp" || /^(hue|lum|sat)(Mod|Off)?$/.test(key)) {
      if (!hsl) {
        const {high,low,degrees} = hueRange(rgb);
        const range = high-low, light = (high+low)/2;
        hsl = [degrees,range ? range/(2*Math.min(light,1-light)) : 0,light];
      }
      if (key==="comp") hsl[0]+=180;
      else if (key.startsWith("hue")) hsl[0]=adjust(key,hsl[0],key==="hueMod" ? amount : num(transform,"val")/60000);
      else {
        const index = key.startsWith("sat") ? 1 : 2;
        hsl[index] = clamp(adjust(key,hsl[index],amount));
      }
      hsl[0] = (hsl[0]%360+360)%360;
      rgb = hslChannels(...hsl);
      continue;
    }
    hsl = undefined;
    if (key==="gray") rgb.fill(.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]);
    else if (key==="gamma" || key==="invGamma") rgb = rgb.map(key==="gamma" ? srgb : linear);
    else if (key==="shade" || key==="tint" || key==="inv") {
      rgb = rgb.map(v=>srgb(key==="inv" ? 1-linear(v) : clamp(linear(v)*amount+(key==="tint" ? 1-amount : 0))));
    } else {
      const index = channels.indexOf(key.replace(/(Off|Mod)$/,""));
      if (index>=0) rgb[index] = srgb(clamp(adjust(key,linear(rgb[index]),amount)));
    }
  }
  if (Math.round(alpha*255)!==255) rgb.push(alpha);
  return "#" + rgb.map(n=>Math.round(clamp(n)*255).toString(16).padStart(2,"0")).join("").toUpperCase();
}
