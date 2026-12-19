// PDF.js sanitizes embedded fonts and addresses their glyphs through private
// character codes. Translate those codes back into an editable Unicode cmap.
type Codes = Record<number, number>;
export type Embedded = {
  data?: Uint8Array;
  loadedName?: string;
  toFontChar?: Codes;
  toUnicode?: { _map?: Record<number, string> };
};

function glyphIndex(view: DataView, offset: number, code: number) {
  const u16 = (i: number) => view.getUint16(offset + i);
  const u32 = (i: number) => view.getUint32(offset + i);
  if (u16(0) === 12) {
    let lo = 0,
      hi = u32(12);
    while (lo < hi) {
      const i = (lo + hi) >>> 1,
        entry = 16 + 12 * i;
      if (code < u32(entry)) hi = i;
      else if (code > u32(entry + 4)) lo = i + 1;
      else return u32(entry + 8) + code - u32(entry);
    }
  }
  if (u16(0) === 4 && code < 65535) {
    const span = u16(6);
    let lo = 0,
      hi = span / 2;
    while (lo < hi) {
      const i = (lo + hi) >>> 1;
      if (code > u16(14 + i * 2)) lo = i + 1;
      else hi = i;
    }
    const first = 16 + span + lo * 2;
    if (lo >= span / 2 || code < u16(first)) return 0;
    const index = first + span * 2;
    const displacement = u16(index);
    const id = displacement ? u16(index + displacement + 2 * (code - u16(first))) : code;
    if (!id && displacement) return 0;
    return (id + u16(first + span)) & 65535;
  }
  return 0;
}

function checksum(view: DataView, offset = 0) {
  let sum = 0;
  for (let i = offset; i < view.byteLength; i += 4) sum += view.getUint32(i);
  return sum >>> 0;
}

export function unicodeFont({ data, toFontChar, toUnicode }: Embedded) {
  if (!data || !toFontChar || !toUnicode?._map) return;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let head = 0,
    directory = 0;
  for (let i = 0; i < view.getUint16(4); i++) {
    const p = 12 + i * 16,
      tag = view.getUint32(p);
    if (tag === 0x636d6170) directory = p;
    if (tag === 0x68656164) head = view.getUint32(p + 8);
  }
  if (!directory || !head) return;
  const base = view.getUint32(directory + 8);
  const subtables = new Set<number>();
  for (let i = 0; i < view.getUint16(base + 2); i++) subtables.add(base + view.getUint32(base + 8 + 8 * i));
  const chars = new Map<number, number>();
  for (const [key, value] of Object.entries(toUnicode._map)) {
    if (!value || typeof value !== "string") continue;
    const code = value.codePointAt(0)!;
    if (value.length !== String.fromCodePoint(code).length || code < 32) continue;
    const encoded = toFontChar[Number(key)];
    if (!Number.isInteger(encoded)) continue;
    for (const offset of subtables) {
      const id = glyphIndex(view, offset, encoded);
      if (id) {
        chars.set(code, id);
        break;
      }
    }
  }
  if (!chars.size) return;
  // Browsers may shape NBSP using the ordinary space. Subset fonts
  // often contain just one of the two codes for their blank glyph.
  if (chars.has(160) && !chars.has(32)) chars.set(32, chars.get(160)!);
  if (chars.has(32) && !chars.has(160)) chars.set(160, chars.get(32)!);
  // A single platform 3 / encoding 10 format 12 subtable covers all planes.
  const start = (data.length + 3) & ~3;
  const output = new Uint8Array(start + 28 + chars.size * 12);
  output.set(data);
  const font = new DataView(output.buffer);
  font.setUint32(directory + 8, start);
  font.setUint32(directory + 12, output.length - start);
  font.setUint16(start + 2, 1);
  font.setUint16(start + 4, 3);
  font.setUint16(start + 6, 10);
  font.setUint32(start + 8, 12);
  font.setUint16(start + 12, 12);
  font.setUint32(start + 16, output.length - start - 12);
  font.setUint32(start + 24, chars.size);
  let at = start + 28;
  for (const [code, id] of [...chars].sort(([a], [b]) => a - b)) {
    font.setUint32(at, code);
    font.setUint32(at + 4, code);
    font.setUint32(at + 8, id);
    at += 12;
  }
  font.setUint32(directory + 4, checksum(font, start));
  font.setUint32(head + 8, 0);
  font.setUint32(head + 8, 0xb1b0afba - checksum(font));
  return output;
}
