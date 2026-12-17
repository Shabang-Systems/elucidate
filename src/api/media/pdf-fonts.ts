import { fontFiles, missingFamily } from "./document-fonts";
import missing from "../../../vendor/pdfjs/ElucidateMissing.ttf?inline";
import { unicodeFont, type Embedded } from "./pdf-font-map";

// Only resolve names from the bundled PDF.js resources. A document cannot
// supply its own filesystem path or network URL.
const resources = import.meta.glob<string>(
  "../../../vendor/pdfjs/{cmaps/*.bcmap,standard_fonts/*.ttf,standard_fonts/*.pfb}",
  {
    query: "?url&no-inline",
    import: "default",
    eager: true,
  },
);

async function loadResource(path: string) {
  const url = resources["../../../vendor/pdfjs/" + path];
  if (!url) throw new Error("pdf_missing_resource");
  const response = await fetch(url);
  if (!response.ok) throw new Error("pdf_resource_failed");
  return new Uint8Array(await response.arrayBuffer());
}

export class StandardFontDataFactory {
  fetch({ filename }: { filename: string }) {
    return loadResource("standard_fonts/" + filename);
  }
}

export class CMapReaderFactory {
  async fetch({ name }: { name: string }) {
    return { cMapData: await loadResource("cmaps/" + name + ".bcmap"), isCompressed: true };
  }
}

const families = new WeakMap<Embedded, Promise<string | undefined>>();
let fallback: Promise<FontFace> | undefined;

export function embeddedFamily(font: Embedded) {
  if (!font.data || !font.loadedName) return;
  let registered = families.get(font);
  if (!registered) {
    registered = Promise.resolve()
      .then(async () => {
        const bytes = unicodeFont(font);
        if (!bytes) return;
        fallback ??= new FontFace(missingFamily, `url("${missing}")`).load();
        const family = "ElucidatePDF_" + font.loadedName;
        const face = await new FontFace(family, bytes).load();
        const marker = await fallback;
        fontFiles.set(marker, missing);
        fontFiles.set(face, new Blob([bytes], { type: "font/ttf" }));
        document.fonts.add(marker);
        document.fonts.add(face);
        return family;
      })
      .catch(() => undefined);
    families.set(font, registered);
  }
  return registered;
}
