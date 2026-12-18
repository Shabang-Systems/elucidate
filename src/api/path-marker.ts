import type { Cap, CapSize } from "./style";

type Marker = { d?: string; ellipse?: [number,number]; inset: number };
const ends: Record<Cap, Marker> = {
  flat: { inset: 0 },
  round: { ellipse: [.5,.5], inset: 0 },
  square: { d: "M-.5 -.5L.5 -.5L.5 .5L-.5 .5Z", inset: 0 },
  arrow: { d: "M-4 -2.5L0 0L-4 2.5", inset: 0 },
  triangle: { d: "M-5 -2.75L.75 0L-5 2.75Z", inset: 0 },
  stealth: { d: "M-4 0L-5 -2.75L0 0L-5 2.75Z", inset: 0 },
  dot: { ellipse: [2.25,2.25], inset: 0 },
  diamond: { d: "M-4 0L-1 -2.5L2 0L-1 2.5Z", inset: 0 },
};

// Dimensions and shaft insets are in stroke widths. Both renderers orient
// this local geometry along the outward tangent at the endpoint.
export function pathMarker(cap: Cap, size?: CapSize): Marker {
  if (!size) return ends[cap];
  const scale = { sm: 2, med: 3, lg: 5 };
  const x = scale[size.length], y = scale[size.width] / 2;
  switch (cap) {
    case "triangle":
      return { d: `M${-x} ${-y}L0 0L${-x} ${y}Z`, inset: x - .5 };
    case "stealth": {
      const notch = size.length === "lg" ? 3 : x - 1;
      return { d: `M${-notch} 0L${-x} ${-y}L0 0L${-x} ${y}Z`, inset: notch };
    }
    case "diamond":
      return { d: `M0 ${-y}L${x/2} 0L0 ${y}L${-x/2} 0Z`, inset: 0 };
    case "dot":
      return { ellipse: [x/2,y], inset: 0 };
    case "arrow": {
      const run = Math.min(x, 4.5), rise = Math.min(y + .25, 2.5);
      const inset = Math.hypot(run, rise) / (2 * rise);
      const back = -run - inset;
      return { d: `M${back} ${-rise}L${-inset} 0L${back} ${rise}`, inset };
    }
    default:
      return ends[cap];
  }
}
