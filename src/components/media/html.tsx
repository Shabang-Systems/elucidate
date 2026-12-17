import { useLayoutEffect, useMemo, useRef } from "react";
import { STRINGS } from "../../assets/strings.js";
import { sanitizeHtml } from "../../api/media/html";

// Apply the script and network policy before parsing
// any authored CSS, including styles from a hand-edited Org source block.
const head = `<!doctype html>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>html,body{margin:0;height:100%;overflow:hidden}body{font-family:Arial,sans-serif}</style>`;

export type HtmlProps = { source: string; width: number; height: number };

// Motion needs read access to layout. Both sandboxes prohibit script execution.
export function HtmlFrame({ source, onReady }: { source: string; onReady?: (doc: Document) => void }) {
  const page = useMemo(() => head + sanitizeHtml(source), [source]);
  const frame = useRef<HTMLIFrameElement>(null);
  useLayoutEffect(() => {
    if (!onReady) return;
    // srcDoc navigation can paint about:blank during the first motion tick.
    // Populate the sandbox synchronously before measuring either endpoint.
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    doc.open();
    doc.write(page);
    doc.close();
    onReady(doc);
  }, [page, onReady]);
  return (
    <iframe
      key={onReady ? source : undefined}
      ref={frame}
      title={STRINGS.html.preview}
      tabIndex={-1}
      sandbox={onReady ? "allow-same-origin" : ""}
      referrerPolicy="no-referrer"
      className="pointer-events-none block size-full border-0"
      srcDoc={onReady ? undefined : page}
    />
  );
}

export function HtmlObject({ source, width, height }: HtmlProps) {
  return (
    <foreignObject width={width} height={height} pointerEvents="none">
      <HtmlFrame source={source} />
    </foreignObject>
  );
}
