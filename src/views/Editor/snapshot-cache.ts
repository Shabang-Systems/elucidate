// Disposable render cache. A cache miss must never prevent opening the deck.
const table = "slides";
const database = new Promise<IDBDatabase>((resolve,reject) => {
  const request = indexedDB.open("elucidate-previews",1);
  request.onupgradeneeded = () => request.result.createObjectStore(table);
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
  request.onblocked = () => reject(new Error("cache_blocked"));
}).catch(() => null);

export async function cachedPreview(path: string, id: string, content: unknown) {
  const db = await database;
  if (!db) return;
  const hash = async (value: string) => Array.from(new Uint8Array(
    await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)))).join(".");
  const key = await hash(path+"\0"+id);
  const version = await hash(JSON.stringify([1, content]));
  const entry = await new Promise<{ version:string; src:string } | undefined>((resolve,reject) => {
    const request = db.transaction(table).objectStore(table).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return {
    src: entry?.version === version ? entry.src : undefined,
    save(src: string) {
      db.transaction(table,"readwrite").objectStore(table).put({ version,src },key);
    },
  };
}
