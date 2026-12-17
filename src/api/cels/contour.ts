import { splitAt } from "../bend";
import { incoming, type Knot } from "../path";

// Match in the same order and normalized coordinates as the Rust sampler.
function expand(short: Knot[], long: Knot[], closed: boolean) {
  let nodes = short;
  const count = short.length;
  let first = 0;
  for (let i = 0; i < count - Number(!closed); i++) {
    const j = (i + 1) % count;
    const last = long.length - (count - i - 1);
    let end = last;
    if (j !== 0 && (closed || j !== count - 1)) {
      let best = Infinity;
      for (let k = first + 1; k <= last; k++) {
        const distance = (long[k].x - short[j].x) ** 2 + (long[k].y - short[j].y) ** 2;
        if (distance < best) { best = distance; end = k; }
      }
    }
    for (; first + 1 < end; first++) nodes = splitAt(nodes, first, 1 / (end - first)).nodes;
    first = end;
  }
  return nodes;
}

export function mixContour(from: Knot[], to: Knot[], closed: boolean, p: number): Knot[] {
  const controls = (nodes: Knot[]) => nodes.map((node, i) => ({
    x: node.x, y: node.y,
    handle: (nodes[i+1] ?? (closed ? nodes[0] : undefined))?.straight ? zero : node.handle ?? zero,
    incoming: node.straight ? zero : incoming(node) ?? zero,
  }));
  const zero = { x: 0, y: 0 };
  from = controls(from);
  to = controls(to);
  const a = from.length < to.length ? expand(from, to, closed) : from;
  const b = to.length < from.length ? expand(to, from, closed) : to;
  const mix = (u = zero, v = zero) => ({ x: u.x + (v.x - u.x) * p, y: u.y + (v.y - u.y) * p });
  return a.map((node, i) => ({
    ...mix(node, b[i]),
    handle: mix(node.handle, b[i].handle),
    incoming: mix(incoming(node), incoming(b[i])),
  }));
}
