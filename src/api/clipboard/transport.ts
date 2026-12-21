import { invoke, isTauri } from "@tauri-apps/api/core";

type Selection = { json: string; png: Blob; text?: string; html?: string };

const native = isTauri() && navigator.platform.startsWith("Mac");
const mime = "application/vnd.elucidate+json";
const custom = "web " + mime;
let pending = Promise.resolve();

export async function writeClipboard(value: Promise<Selection> | string): Promise<void> {
  if (typeof value === "string" && !native) return navigator.clipboard.writeText(value);
  const payload: Promise<Selection> = typeof value === "string"
    ? Promise.resolve({ json: "", png: new Blob(), text: value }) : value;
  if (native) {
    // PNG rendering may finish out of order. Publish in copy order and let an
    // immediate paste wait for its selection, even if an earlier copy failed.
    const write = Promise.all([pending, payload]).then(async ([, { json, text, png, html }]) => {
      const parts: BlobPart[] = [];
      for (const field of [new Blob([json]), new Blob([text ?? ""]), png, new Blob([html ?? ""])]) {
        const header = new DataView(new ArrayBuffer(4));
        header.setUint32(0, field.size, true);
        parts.push(header, field);
      }
      await invoke("write_clipboard", new Uint8Array(await new Blob(parts).arrayBuffer()));
    });
    pending = write.catch(() => {});
    return write;
  }

  // WebKit requires write to start in the original user gesture. Supply promised
  // representations, and keep fallback HTML inert even when pasted in rich text.
  const formats: Record<string, Promise<Blob>> = {
    "image/png": payload.then(({ png }) => png),
    "text/plain": payload.then(({ text }) => new Blob([text ?? ""], { type: "text/plain" })),
  };
  if (ClipboardItem.supports?.(custom)) {
    formats[custom] = payload.then(({ json }) => new Blob([json], { type: mime }));
    formats["text/html"] = payload.then(({html}) => new Blob([html ?? ""],{type:"text/html"}));
  } else {
    formats["text/html"] = payload.then(({ json, text, html }) => {
      const span = document.createElement("span");
      span.dataset.elucidate = encodeURIComponent(json);
      if (html) span.innerHTML = html;
      else span.textContent = text ?? "";
      return new Blob([span.outerHTML], { type: "text/html" });
    });
  }
  const write = navigator.clipboard.write([new ClipboardItem(formats)]);
  pending = write.catch(() => {});
  return write;
}

export async function readClipboard(): Promise<Partial<Selection>> {
  if (native) {
    await pending;
    const packet = await invoke<ArrayBuffer>("read_clipboard");
    const data = new DataView(packet);
    let offset = 0;
    const field = () => {
      const size = data.getUint32(offset, true);
      offset += 4;
      const bytes = new Uint8Array(packet, offset, size);
      offset += size;
      return bytes;
    };
    const decoder = new TextDecoder();
    const json = decoder.decode(field()) || undefined;
    const text = decoder.decode(field()) || undefined;
    const png = field();
    const html = decoder.decode(field()) || undefined;
    return { json, text, html, png: png.length ? new Blob([png], { type: "image/png" }) : undefined };
  }

  await pending;
  const [item] = await navigator.clipboard.read();
  if (!item) return {};
  const read = (type: string) => item.types.includes(type) ? item.getType(type) : undefined;
  const [selection, plain, png, html] = await Promise.all([
    read(custom), read("text/plain"), read("image/png"), read("text/html"),
  ]);
  let json = await selection?.text();
  const markup = await html?.text();
  if (markup && !json) {
    const encoded = markup.match(/\sdata-elucidate="([^"]+)"/)?.[1];
    if (encoded) {
      try { json = decodeURIComponent(encoded); } catch { /* Other applications may set this attribute. */ }
    }
  }
  return { json, html: markup, text: (await plain?.text()) || undefined, png };
}
