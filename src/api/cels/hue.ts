// A hue turn preserves the minimum and maximum channels in either
// normalized RGB or byte RGB. Each sixth of the wheel varies one channel.
export function hueRange([r,g,b]:number[]) {
  const low = Math.min(r,g,b), high = Math.max(r,g,b), range = high-low;
  const sector = !range ? 0 : high === r ? (g-b)/range : high === g ? 2+(b-r)/range : 4+(r-g)/range;
  return {low,high,degrees:(sector < 0 ? sector+6 : sector)*60};
}

export function hueChannels(degrees:number, low:number, high:number) {
  const sector = (degrees%360+360)%360/60;
  return [0,4,2].map(offset => {
    const phase = (sector+offset)%6;
    const weight = Math.min(1, Math.max(0, Math.abs(phase-3)-1));
    return low+(high-low)*weight;
  });
}

export function rotateHue(color: string, degrees: number) {
  if (!degrees || !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color)) return color;
  const initial = hueRange([1,3,5].map(i => parseInt(color.slice(i,i+2),16)));
  if (initial.low === initial.high) return color;
  const rgb = hueChannels(initial.degrees+degrees,initial.low,initial.high);
  return "#" + rgb.map(v=>Math.round(v).toString(16).padStart(2,"0")).join("").toUpperCase() + color.slice(7);
}
