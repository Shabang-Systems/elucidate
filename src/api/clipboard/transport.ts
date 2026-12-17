import { invoke, isTauri } from "@tauri-apps/api/core";

type Selection = { json: string; png: Blob; text?: string };

const native = isTauri() && navigator.platform.startsWith("Mac");
const mime = "application/vnd.elucidate+json";
const custom = "web " + mime;
let pending = Promise.resolve();

export async function writeClipboard(payload: Promise<Selection>): Promise<void> {
  if (native) {
    // PNG rendering may finish out of order. Publish in copy order and let an
    // immediate paste wait for its selection, even if an earlier copy failed.
    const write = Promise.all([pending, payload]).then(async ([, { json, text, png }]) => {
      const parts: BlobPart[] = [];
      for (const field of [new Blob([json]), new Blob([text ?? ""]), png]) {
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
  } else {
    formats["text/html"] = payload.then(({ json, text }) => {
      const span = document.createElement("span");
      span.dataset.elucidate = encodeURIComponent(json);
      span.textContent = text ?? "";
      return new Blob([span.outerHTML], { type: "text/html" });
    });
  }
  return navigator.clipboard.write([new ClipboardItem(formats)]);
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
    return { json, text, png: png.length ? new Blob([png], { type: "image/png" }) : undefined };
  }

  const [item] = await navigator.clipboard.read();
  if (!item) return {};
  const read = (type: string) => item.types.includes(type) ? item.getType(type) : undefined;
  const [selection, plain, png, html] = await Promise.all([
    read(custom), read("text/plain"), read("image/png"), item.types.includes(custom) ? undefined : read("text/html"),
  ]);
  let json = await selection?.text();
  if (html) {
    const encoded = (await html.text()).match(/\sdata-elucidate="([^"]+)"/)?.[1];
    if (encoded) {
      try { json = decodeURIComponent(encoded); } catch { /* Other applications may set this attribute. */ }
    }
  }
  return { json, text: (await plain?.text()) || undefined, png };
}
