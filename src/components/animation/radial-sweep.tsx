type Props = { fraction: number; spokes: number; wedge: boolean; exiting?: boolean; feather: number };

// Nested sectors approximate an angular gradient. Each successive sector
// tops up the alpha by one equal step, including when played backwards.
export function RadialSweep({ fraction, spokes, wedge, exiting, feather }: Props) {
  const layers = feather ? 20 : 1;
  return Array.from({length:layers}, (_,i) => {
    const p = Math.min(1, Math.max(0,(1+feather)*fraction-feather*(i+.5)/layers));
    if (!p) return null;
    const opacity = 1/(layers-i);
    if (p === 1) return <circle key={i} r={1} opacity={opacity} />;
    const angle = 2*Math.PI*p/spokes;
    const start = wedge ? (exiting ? 180 : 0)-180*p : exiting ? -360*p/spokes : 0;
    return <g key={i} opacity={opacity} transform={`rotate(${start})`}>
      {Array.from({length:spokes}, (_,j) => <path key={j} transform={`rotate(${360*j/spokes})`}
        d={`M0 0V-1A1 1 0 ${angle>Math.PI?1:0} 1 ${Math.sin(angle)} ${-Math.cos(angle)}Z`} />)}
    </g>;
  });
}
