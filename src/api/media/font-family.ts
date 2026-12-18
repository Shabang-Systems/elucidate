const families = new Map<string, string>();
const utf8 = new TextEncoder();
const prefix = "fallback:";
let measure: CanvasRenderingContext2D | undefined;

// Preserve the requested name when the local renderer needs Carlito.
// FontFaceSet.check can report success for an unknown system family.
export function portableFont(family: string) {
  const saved = families.get(family);
  if (saved) return saved;
  if (!family.trim() || /^(?:Switzer|font:|system:|pdf:|fallback:)/i.test(family.trim()) ||
      /\p{Cc}/u.test(family) || utf8.encode(family).length > 1024) return "Carlito";
  let font = prefix + family;
  if (typeof document !== "undefined") {
    const widths = ["monospace", "serif"].map(base => {
      measure ??= document.createElement("canvas").getContext("2d")!;
      measure.font = "48px " + JSON.stringify(family) + ", " + base;
      return measure.measureText("MWim.01234").width;
    });
    if (widths[0] === widths[1]) font = family;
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
