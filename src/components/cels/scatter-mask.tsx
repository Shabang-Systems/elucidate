// Keep the reveal order stable across playback, backward seeks and reloads.
function shuffled(count: number) {
  const order = Array.from({ length: count }, (_, i) => i);
  let seed = 0x3e7cb1;
  for (let i=count-1; i>0; i--) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const j = Math.floor((seed >>> 0) / 0x100000000 * (i+1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

const cols = 54, rows = 42;
const cells = shuffled(cols*rows).map(i => `M${i%cols} ${Math.floor(i/cols)}h1v1h-1Z`);
const bands = shuffled(128);

type Props = { width: number; height: number; kind: "dissolve" | "randomBar"; vertical: boolean; t: number };

export function ScatterMask({ width, height, kind, vertical, t }: Props) {
  if (kind === "dissolve") {
    const count = Math.round(cells.length * Math.max(0, Math.min(1, (t-.066)/.87)));
    return <path transform={`scale(${width/cols} ${height/rows})`} d={cells.slice(0,count).join("")} />;
  }
  // Adjacent bands overlap in time. Batch equal opacity levels into a
  // single path to keep flat regions seamless at fractional zoom.
  const levels = new Map<number,string[]>();
  for (const [i,rank] of bands.entries()) {
    const p = Math.min(1, Math.max(0, (t-.085-.39*rank/bands.length)/.44));
    const opacity = Math.round(64*p*p*(3-2*p))/64;
    if (!opacity) continue;
    const paths = levels.get(opacity) ?? [];
    paths.push(`M0 ${i}h1v1h-1Z`);
    levels.set(opacity, paths);
  }
  return <g transform={vertical ? `matrix(0 ${height} ${width/bands.length} 0 0 0)` : `scale(${width} ${height/bands.length})`}>
    {Array.from(levels, ([opacity, paths]) => <path key={opacity} opacity={opacity} d={paths.join("")} />)}
  </g>;
}
