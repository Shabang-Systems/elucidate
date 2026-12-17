import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Scene } from "../scene";
import { first, Parts } from "./xml";
import { JSZip } from "../../../vendor/export/pptxgen.mjs";

type Address = { part: string; shape: string };
export type Addresses = Record<string,Address>;
type Metadata = { original: Scene; addresses: Addresses };
const preview = new Map<string,{source:File;metadata:Metadata}>();

// Reuse the original theme, masters, media, notes and timing graph when the
// slide structure still matches. Viewport and template edits are independent.
export async function archive(file: File, scene: Scene, addresses: Addresses) {
  const { alignment, library, ...original } = scene;
  const metadata = {original,addresses};
  if (!isTauri()) {
    preview.set(scene.order[0],{source:file,metadata});
    return;
  }
  const index = new TextEncoder().encode(JSON.stringify(metadata));
  const payload = new Uint8Array(4+index.length+file.size);
  new DataView(payload.buffer).setUint32(0,index.length,true);
  payload.set(index,4);
  payload.set(new Uint8Array(await file.arrayBuffer()),4+index.length);
  await invoke("archive_presentation",payload);
}

function equivalent(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a-b)<1e-8;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const keys = Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwnProperty.call(b,k) &&
    equivalent(Reflect.get(a,k),Reflect.get(b,k)));
}

export async function originalPresentation(scene: Scene) {
  const saved = preview.get(scene.order[0]);
  let metadata = saved?.metadata;
  if (isTauri()) {
    const bytes = await invoke<ArrayBuffer>("presentation_source",{metadata:true});
    if (!bytes.byteLength) return;
    metadata = JSON.parse(new TextDecoder().decode(bytes)) as Metadata;
  }
  if (!metadata) return;
  const {original,addresses}=metadata;
  if (!equivalent(original.order,scene.order) || !equivalent(original.slides,scene.slides) ||
      !equivalent(original.objectOrder,scene.objectOrder) || !equivalent(original.animation,scene.animation)) return;
  const edits = new Map<string,{shape:string;text:string}[]>();
  for (const id of scene.objectOrder) {
    const a = original.objects[id], b = scene.objects[id];
    if (equivalent(a,b)) continue;
    const address = addresses[id];
    if (!address || a.content.kind !== "text" || b.content.kind !== "text" ||
        !equivalent({...a,content:b.content},b)) return;
    const list = edits.get(address.part) ?? [];
    list.push({shape:address.shape,text:b.content.text});
    edits.set(address.part,list);
  }
  const bytes = saved ? await saved.source.arrayBuffer() : await invoke<ArrayBuffer>("presentation_source",{metadata:false});
  if (!bytes.byteLength) return;
  if (!edits.size) return new Uint8Array(bytes);
  const zip = await JSZip.loadAsync(bytes);
  const parts = new Parts(zip);
  for (const [key,changes] of edits) {
    const doc = await parts.xml(key);
    for (const change of changes) {
      const shape = Array.from(doc.getElementsByTagNameNS("*","sp")).find(o=> first(o,"cNvPr")?.getAttribute("id")===change.shape);
      const body = first(shape,"txBody");
      if (!body) return;
      const lines = change.text.split("\n");
      const paragraphs = Array.from(body.children).filter(p=>p.localName==="p");
      if (lines.length!==paragraphs.length) return;
      for (const [i,p] of paragraphs.entries()) {
        const runs = Array.from(p.getElementsByTagNameNS("*","t"));
        if (!runs.length && lines[i]) return;
        let start = 0;
        for (const [j,run] of runs.entries()) {
          const end = j===runs.length-1 ? lines[i].length : start+(run.textContent?.length ?? 0);
          run.textContent = lines[i].slice(start,end);
          start=end;
        }
      }
    }
    zip.file(key,new XMLSerializer().serializeToString(doc));
  }
  return zip.generateAsync({type:"uint8array",compression:"DEFLATE"});
}
