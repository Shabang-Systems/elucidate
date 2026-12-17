import { RadialSweep } from "./radial-sweep";
import type { Box } from "../../api/scene";

type Props = { id: string; box: Box; effect: string; exiting: boolean; progress: number };

// A shared texture encodes when each cell becomes visible. Only the alpha
// transfer changes during playback, including when seeking backwards.
const textures = new Map<string,string>();
function noiseTexture(width: number, height: number) {
  const key = width+"x"+height;
  const cached = textures.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  const image = context.createImageData(width,height);
  image.data.fill(255);
  let seed = 0x3e7cb1;
  for (let i=3; i<image.data.length; i+=4) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    image.data[i] = 1+(seed >>> 0)%255;
  }
  context.putImageData(image,0,0);
  const url = canvas.toDataURL();
  textures.set(key,url);
  return url;
}

export function PatternMask({id, effect, progress, exiting, box: {x,y,width,height}}: Props) {
  const dissolve = effect === "dissolve";
  const bars = effect.startsWith("randomBars");
  const strips = effect.startsWith("strips");
  const t = Math.min(1,Math.max(0,progress));
  let pattern;
  if (bars || dissolve) {
    const texture = dissolve ? noiseTexture(256,256) : effect === "randomBarsVertical"
      ? noiseTexture(256,1) : noiseTexture(1,256);
    const p = Math.min(1,Math.max(0,(t-.08)/.84));
    const threshold = dissolve ? p*p*(3-2*p) : Math.max(0,Math.min(1,1.34*t-.17));
    const slope = dissolve ? 12 : 5;
    pattern = <>
      <filter id={id+"noise"} x="0" y="0" width="1" height="1">
        <feComponentTransfer><feFuncA type="linear" slope={slope} intercept={.5+slope*(threshold-1)} /></feComponentTransfer>
      </filter>
      <image href={texture} width="1" height="1" preserveAspectRatio="none" style={{imageRendering:"pixelated"}}
        filter={`url(#${id}noise)`} />
    </>;
  } else if (strips) {
    const left = effect.endsWith("Left"), up = effect.includes("Up");
    // Each diagonal of the 16 × 16 mask starts one step later.
    pattern = <g transform={`translate(${+left} ${+up}) scale(${left?-1:1} ${up?-1:1})`}>
      {Array.from({length:31}, (_,i) => {
        const alpha = Math.min(1,Math.max(0,(35*t-i)/5));
        if (!alpha) return null;
        const start = Math.max(0,i-15), end = Math.min(i,15);
        let path = "";
        for (let j=start; j<=end; j++) path += `M${j} ${i-j}h1v1h-1Z`;
        return <path key={i} d={path} opacity={alpha} transform="scale(.0625)" />;
      })}
    </g>;
  } else {
    const wedge = effect === "wedge";
    const spokes = wedge ? 1 : Number(effect.slice(5));
    pattern = <g transform="translate(.5 .5)">
      <RadialSweep fraction={t} spokes={spokes} wedge={wedge} exiting={exiting} feather={.14} />
    </g>;
  }
  return <mask id={id} maskUnits="userSpaceOnUse" x={x} y={y} width={width} height={height}>
    <g fill="white" transform={`translate(${x} ${y}) scale(${width} ${height})`}>{pattern}</g>
  </mask>;
}
