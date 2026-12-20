// Keep genuine families like “Sans Condensed” intact. Only collapse a
// weight suffix when the platform also offers its parent family.
const weights: Record<string, number> = {
  thin: 100, extralight: 200, light: 300, regular: 400, medium: 500,
  semibold: 600, demibold: 600, bold: 700, extrabold: 800, black: 900,
};
export function familyFace(name: string) {
  if (/^(?:pdf|font):/.test(name)) return;
  name = name.replace(/^(?:system|fallback):/, "");
  const match = /^(.+?)[ -]+((?:(?:extra|semi|demi)[ -]?)?(?:light|bold)|thin|regular|medium|black)$/i.exec(name);
  if (!match) return;
  const weight = weights[match[2].replace(/[ -]/g, "").toLowerCase()];
  if (weight) return { family: match[1], weight };
}

export function localFace(font: string) {
  const face = familyFace(font);
  if (face && portableFont(face.family) === face.family) return face;
}

const families = new Map<string, string>();
const utf8 = new TextEncoder();
const prefix = "fallback:";
let measure: CanvasRenderingContext2D | undefined;

// Measuring a run before its italic face loads can bake a fallback baseline into the deck.
export function loadCarlito(fonts: Pick<FontFaceSet, "load">) {
  return Promise.all(["normal", "bold", "italic", "italic bold"].map(face =>
    fonts.load(`${face} 16px Carlito`)));
}

// Preserve the requested name when the local renderer needs Carlito.
// FontFaceSet.check can report success for an unknown system family.
export function portableFont(family: string, embedded?: ReadonlyMap<string, string>) {
  // A deck can supply its own face even when another deck already measured this family.
  const asset = embedded?.get(family.toLowerCase());
  if (asset) return asset;
  const saved = families.get(family);
  if (saved) return saved;
  if (!family.trim() || /^(?:Switzer|font:|system:|pdf:|fallback:)/i.test(family.trim()) ||
      /\p{Cc}/u.test(family) || utf8.encode(family).length > 1024) return "Carlito";
  let font = prefix + family;
  if (typeof document !== "undefined") {
    // A script-specific face may cover only part of the sample. Compare
    // each stack with its own fallback so a missing Latin glyph is harmless.
    measure ??= document.createElement("canvas").getContext("2d")!;
    const sample = "MWim.01234 東京 あ 한글 مرحبا שלום กข क বাংলা தமிழ்";
    for (const base of ["monospace", "serif"]) {
      measure.font = "48px " + base;
      const width = measure.measureText(sample).width;
      measure.font = "48px " + JSON.stringify(family) + ", " + base;
      if (measure.measureText(sample).width !== width) {
        font = family;
        break;
      }
    }
  }
  if (utf8.encode(font).length > 1024) return "Carlito";
  families.set(family, font);
  return font;
}

// Check the current machine again when opening a deck written elsewhere.
export function renderedFont(font: string) {
  if (!font.startsWith(prefix)) return font;
  const local = portableFont(font.slice(prefix.length));
  return local.startsWith(prefix) ? "Carlito" : local;
}
