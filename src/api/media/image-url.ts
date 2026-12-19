// The browser can resample identical pictures differently when it decodes
// them under separate URLs. Share only the decoded resource, never the
// object identity, crop, or editable source path.
type ImageResource = { key: string; url: string; references: number; ready?: Promise<HTMLImageElement> };
const resources = new Map<string, ImageResource>();

export async function retainImage(blob: Blob) {
  const digest = crypto.subtle && await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  const key = digest ? blob.type + ":" + String.fromCharCode(...new Uint8Array(digest)) : crypto.randomUUID();
  let resource = resources.get(key);
  if (!resource) {
    resource = { key, url: URL.createObjectURL(blob), references: 0 };
    resources.set(key, resource);
    // WebKit can resample a visible SVG picture differently when a later
    // preload decodes its URL. Finish one decode before the first mount.
    if (typeof Image !== "undefined") {
      const image = new Image();
      image.src = resource.url;
      resource.ready = image.decode().then(() => image);
    }
  }
  resource.references++;
  try {
    await resource.ready;
    return resource;
  } catch (error) {
    releaseImage(resource);
    throw error;
  }
}

export function releaseImage(resource: ImageResource) {
  if (--resource.references) return;
  resources.delete(resource.key);
  URL.revokeObjectURL(resource.url);
}
