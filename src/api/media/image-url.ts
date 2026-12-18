// The browser can resample identical pictures differently when it decodes
// them under separate URLs. Share only the decoded resource, never the
// object identity, crop, or editable source path.
type ImageResource = { key: string; url: string; references: number };
const resources = new Map<string, ImageResource>();

export async function retainImage(blob: Blob) {
  const digest = crypto.subtle && await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  const key = digest ? blob.type + ":" + String.fromCharCode(...new Uint8Array(digest)) : crypto.randomUUID();
  const resource = resources.get(key) ?? { key, url: URL.createObjectURL(blob), references: 0 };
  resource.references++;
  resources.set(key, resource);
  return resource;
}

export function releaseImage(resource: ImageResource) {
  if (--resource.references) return;
  resources.delete(resource.key);
  URL.revokeObjectURL(resource.url);
}
