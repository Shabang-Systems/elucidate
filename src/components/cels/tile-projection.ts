// Flip midpoints in 30 fps reference frames. Office staggers the two
// checker directions differently, even on the same 7 × 5 grid.
const across = [
  8.1,14.7,10.4,11.9,13.8,19.4,21,
  12.7,12.5,15.2,15.6,13.9,21.6,17.9,
  10.4,11.3,11.7,17.2,14.3,18.6,21.8,
  12.8,10.2,16.2,13,19.4,15.8,17.5,
  6.1,9.6,14.3,12.3,15.5,18,19.2,
];
const down = [
  10.3,14.9,8.7,8.3,8.4,12.1,11.7,
  16.7,14.5,15.4,13.9,10.2,16,10.5,
  16,15.1,13.6,17.2,12.4,14.8,16.1,
  20.2,15.6,19.9,14.8,19.3,13.8,13.6,
  15.3,16.9,19.7,15.8,17.1,17.7,17,
];

function turn(frame: number, midpoint: number) {
  const delta = Math.max(-1, Math.min(1, (frame-midpoint)/Math.min(7.4,midpoint,30-midpoint)));
  return (1 + Math.sin(delta*Math.PI/2))/2;
}

// Project one edge of a rotating face. Coordinates are relative to the
// optical center, so moving the slide on the canvas cannot change its pose.
function project(center: number, offset: number, depth: number, distance: number) {
  const scale = distance/(distance-depth);
  return { at: (center+offset)*scale, scale };
}

export function checkerFace(index: number, t: number, horizontal: boolean, center: number, length: number, distance: number) {
  const phase = turn(t*30, (horizontal ? across : down)[index]);
  const angle = Math.PI*phase;
  const delta = length/2*Math.cos(angle);
  const depth = length/2*Math.sin(angle)*(horizontal ? -1 : 1);
  const a = project(center,-delta,-depth,distance);
  const b = project(center,delta,depth,distance);
  const front = a.at < b.at;
  return { a: front ? a : b, b: front ? b : a, front, light: .25+.75*Math.abs(Math.cos(angle)) };
}

export function blindFaces(index: number, count: number, t: number, length: number, distance: number) {
  const strip = index+.5-count/2;
  const phase = turn(t*30, 7.7+Math.abs(strip)*10.8/count*2);
  if (phase === 0 || phase === 1) {
    const a = { at: (strip-.5)*length, scale: 1 };
    const b = { at: (strip+.5)*length, scale: 1 };
    return [{ a, b, front: phase === 0, light: 1 }];
  }
  // A triangular slat rotates through 120°. The two faces share a ridge.
  const angle = (1-2*phase)*Math.PI/3;
  const radius = length/Math.sqrt(3);
  const vertex = (theta: number) => project(strip*length, radius*Math.sin(theta),
    radius*(Math.cos(theta)-.5), distance);
  const ridge = vertex(angle);
  return [
    { a: vertex(angle-2*Math.PI/3), b: ridge, front: true, light: Math.min(1, Math.max(.3,1.84-2*phase)) },
    { a: ridge, b: vertex(angle+2*Math.PI/3), front: false, light: Math.min(1, Math.max(.3,2*phase-.16)) },
  ].filter(face => face.b.at > face.a.at);
}
