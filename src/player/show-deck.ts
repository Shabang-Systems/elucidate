import type { Scene } from "../api/scene";
import { pageNumbers } from "../api/page-number";
import { routeMarkers } from "../api/slide-route";

function subset<T>(source: Record<string, T>, ids: Set<string>) {
  return Object.fromEntries(Object.entries(source).filter(([id]) => ids.has(id)));
}

// Use the same reachability as page fields. Equal-distance branches keep
// outline order. Never package off-route content, notes or media.
export function showDeck(source: Scene): Scene {
  const distance = pageNumbers(source);
  const order = source.order.filter(id => distance.has(id))
    .sort((a,b) => distance.get(a)! - distance.get(b)!);
  const slides = new Set(order);
  const objectOrder = source.objectOrder.filter(id => {
    const owner = source.objects[id].parent;
    return owner && slides.has(owner);
  });
  const data = source.animation;
  const show: Scene = { order, slides: subset(source.slides, slides),
    objectOrder, objects: subset(source.objects, new Set(objectOrder)) };
  if (!data) return show;
  const { ends } = routeMarkers(source.order, data);
  const links = Object.entries(data.slideLinks ?? {}).filter(([, link]) =>
    slides.has(link.from) && !ends.includes(link.from) && slides.has(link.to));
  if (order.length === source.order.length && order.every((id,i) => id === source.order[i]) &&
      objectOrder.length === source.objectOrder.length && links.length === Object.keys(data.slideLinks ?? {}).length) {
    return { ...show, animation: data };
  }
  const owners = new Set(order);
  for (const id of objectOrder) {
    owners.add(id);
    for (const group of source.objects[id].groups ?? []) owners.add(group);
  }
  const sequences = subset(data.sequences, owners);
  const steps = new Set(owners);
  for (const frames of Object.values(sequences)) for (const frame of frames) steps.add(frame.id);
  for (const [id] of links) steps.add(id);
  show.animation = {
    ...data, sequences, transitions: subset(data.transitions, steps),
    handles: data.handles.filter(pin => owners.has(pin.owner)),
    introduced: subset(data.introduced, owners),
    slideLinks: data.slideLinks && Object.fromEntries(links),
    endDelays: data.endDelays && subset(data.endDelays, slides),
    ends: ends.filter(id => slides.has(id)),
  };
  return show;
}
