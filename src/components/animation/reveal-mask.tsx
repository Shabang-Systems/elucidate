import type { Box } from "../../api/scene";

type Props = { id: string; box: Box; effect: string; exiting: boolean; progress: number };

// Coordinates run from the center to the edge in a unit square. Keeping the
// gradient in that space gives a wide rectangle the same timing as a square.
export function RevealMask({ id, box: { x, y, width, height }, effect, exiting, progress }: Props) {
  const checker = effect.startsWith("checker");
  // During an outward exit the center disappears first. Checkerboard
  // instead retracts each strip toward its original edge.
  const inward = !checker && effect.endsWith("In") !== exiting;
  const edge = (inward ? 1 - progress : progress) * 1.14;
  const opacity = (distance: number) => {
    const inside = Math.min(1, Math.max(0, (edge-distance)/.14));
    return inward ? 1-inside : inside;
  };
  const stops = [0, Math.max(0, edge-.14), Math.min(1, edge), 1].map((distance, index) =>
    <stop key={index} offset={distance} stopColor="white" stopOpacity={opacity(distance)} />);
  const paint = `url(#${id}ink)`;
  // Subpixel offsets measured from Office masks, capped for small shapes.
  const px = Math.min(.01, .5/width), py = Math.min(.01, .25/height);
  const across = effect === "checkerAcross";
  const checkerTransform = across ? `translate(${px} ${py})` : `matrix(0 1 1 0 ${px} ${py})`;
  const vertical = effect.startsWith("splitVertical");
  const diamond = effect.startsWith("diamond");
  const split = effect.startsWith("split");
  const circle = effect.startsWith("circle");
  const rotations = split ? (vertical ? [90,270] : [0,180]) : [0,90,180,270];
  const plus = effect.startsWith("plus");
  const sector = plus ? "M0 0L.5 .5H0Z M1 0L.5 .5H1Z" : split ? "M0 0H1V.5H0Z" : diamond ? "M.5 0H1V.5H.5Z" : "M0 0H1L.5 .5Z";
  return <mask id={id} maskUnits="userSpaceOnUse" x={x} y={y} width={width} height={height}>
    <g transform={`translate(${x} ${y}) scale(${width} ${height})`}>
      {checker ? <g transform={checkerTransform}>
        <linearGradient id={id+"ink"} gradientUnits="userSpaceOnUse" x2={1/6} spreadMethod="repeat">{stops}</linearGradient>
        {Array.from({length:6}, (_, i) => <rect key={i} x={-.01} width={1.1} y={i ? 0 : -.01} height={1/6 + (i ? 0 : .01)}
          transform={`translate(${i%2 ? -1/12 : 0} ${i/6})`} fill={paint} />)}
      </g> : circle ? <>
        <radialGradient id={id+"ink"} r={Math.SQRT1_2}>{stops}</radialGradient>
        <rect width={1} height={1} fill={paint} />
      </> : <>
        <linearGradient id={id+"ink"} gradientUnits="userSpaceOnUse" x1={.5} y1={.5}
          x2={diamond ? 1 : .5} y2={0}>{stops}</linearGradient>
        {rotations.map(angle =>
          <path key={angle} fill={paint}
            transform={`rotate(${angle} .5 .5)`}
            d={sector} />)}
      </>}
    </g>
  </mask>;
}
