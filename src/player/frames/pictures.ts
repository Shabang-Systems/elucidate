// The film's image table includes every branch and intermediate pose. Keep
// the decoded elements reachable for the lifetime of the projector.
export async function prepareImages(urls: readonly string[]) {
  const pictures: HTMLImageElement[] = [];
  const queue = new Set(urls).values();
  await Promise.all(Array.from({ length: Math.min(6, urls.length) }, async () => {
    for (const url of queue) {
      const image = new Image();
      pictures.push(image);
      image.src = url;
      // A damaged asset must not prevent the rest of the show from starting.
      await image.decode().catch(() => {});
    }
  }));
  return pictures;
}
