// With lightness and saturation fixed, a hue turn keeps the minimum and
// maximum RGB channels. Each sixth of the wheel varies one channel.
export function rotateHue(color: string, degrees: number) {
  if (!degrees || !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color)) return color;
  const [r,g,b] = [1,3,5].map(i => parseInt(color.slice(i, i+2),16));
  const low = Math.min(r,g,b), high = Math.max(r,g,b), range = high-low;
  if (!range) return color;
  const hue = high === r ? (g-b)/range : high === g ? 2+(b-r)/range : 4+(r-g)/range;
  const rgb = [0,4,2].map(offset => {
    const phase = (hue + degrees/60 + offset + 12) % 6;
    const weight = Math.min(1, Math.max(0, Math.abs(phase-3)-1));
    return Math.round(low + range*weight).toString(16).padStart(2,"0");
  });
  return "#" + rgb.join("").toUpperCase() + color.slice(7);
}
