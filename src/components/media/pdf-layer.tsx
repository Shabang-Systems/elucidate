import { ScenePose } from "../animation/scene-pose";
import { usePdfPages, type PageRequest } from "./use-pdf-pages";
import { useAppSelector } from "../../api/store";
import { pageTransform } from "../../api/media/pdf-layout";
import type { Item, SceneTransition } from "../scene";

const pageKey = (item: Item) => JSON.stringify([item.pdf, item.pdfPage ?? 1]);

export function usePdfLayers(
  items: Item[],
  zoom: number | undefined,
  moving?: ReadonlySet<string>,
  interactive?: boolean,
  excluded?: Set<string>,
  peripheral?: ReadonlySet<string>,
  changes?: SceneTransition["changes"],
) {
  const editing = useAppSelector((state) => state.slides.viewport.selection.editing);
  const preview = useAppSelector((state) => state.slides.viewport.stylePreview);
  const tiles = useAppSelector((state) => state.slides.viewport.tilePreview);
  const shears = useAppSelector((state) => state.slides.viewport.shearPreview);
  const crops = useAppSelector((state) => state.slides.viewport.cropPreview);
  const resizing = useAppSelector((state) => state.slides.viewport.resize?.id);
  const scope = useAppSelector((state) => state.slides.viewport.scope);
  // A repeated page shares the highest detail needed by any visible copy.
  const sources = new Map<string, PageRequest>();
  for (const item of items) {
    if (!item.pdf || item.pdfIndex === undefined) continue;
    if (item.pdfIndex !== 0 && item.content?.kind !== "image") continue;
    const key = pageKey(item);
    const source = sources.get(key) ?? { focused: false, images: [] };
    if (item.pdfIndex === 0) {
      source.focused ||= !peripheral?.has(item.parent ?? item.id);
      sources.set(key, source);
    }
    if (item.content?.kind === "image") source.images.push([item.pdfIndex, item.content.src]);
  }
  const pages = usePdfPages(JSON.stringify([...sources].sort()), zoom);
  const paint = new Map<string, React.ReactNode>();
  if (!pages.size && !sources.size) return paint;
  for (let i = 0; i < items.length; i++) {
    const first = items[i];
    if (!first.pdf || first.pdfIndex !== 0) continue;
    const page = pages.get(pageKey(first));
    if (!page) {
      paint.set(first.id, <g data-asset-pending={page === undefined ? "" : undefined}
        data-asset-failed={page === null ? "" : undefined}>
        <ScenePose item={first} zoom={zoom} interactive={interactive} />
      </g>);
      continue;
    }
    if (!page.url) continue;
    const { layout, url } = page;
    const members = items.slice(i, i + layout.items.length);
    const group = first.groups?.[first.groups.length - 1];
    // An open group keeps individual hit targets, even while the page
    // image owns the paint. Only real changes require native rendering.
    const inspect = interactive && (!group || scope === group);
    const hit = interactive && !inspect;
    if (
      members.some(
        (o) =>
          o.pdf !== first.pdf ||
          o.pdfPage !== first.pdfPage ||
          o.groups?.[o.groups.length - 1] !== group ||
          excluded?.has(o.id) ||
          editing === o.id ||
          preview?.[o.id] ||
          shears?.[o.id] !== undefined || crops?.[o.id] || tiles?.[o.id] ||
          resizing === o.id ||
          moving?.has(o.id) !== moving?.has(first.id),
      )
    )
      continue;
    const transform = pageTransform(layout, members, changes);
    if (!transform) continue;
    for (const item of members) paint.set(item.id, null);
    paint.set(
      first.id,
      <image
        data-pdf-page={first.pdfPage ?? 1}
        data-object={hit ? first.id : undefined}
        pointerEvents={hit ? "all" : "none"}
        href={url}
        transform={transform.toString()}
        width={layout.width}
        height={layout.height}
        preserveAspectRatio="none"
      />,
    );
    if (inspect)
      for (const member of members)
        paint.set(
          member.id,
          <>
            {paint.get(member.id)}
            <g opacity={0}>
              <ScenePose item={member} zoom={zoom} interactive />
            </g>
          </>,
        );
    i += members.length - 1;
  }
  return paint;
}
