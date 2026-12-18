// PowerPoint font parts may contain a bare sfnt or an Embedded OpenType
// envelope. Keep the part intact and give the renderer only the sfnt.
// https://www.w3.org/submissions/EOT/#Version1
export function fontPayload(buffer: ArrayBuffer) {
  if (buffer.byteLength < 12 || buffer.byteLength > 64 * 1024 * 1024) return;
  let data = new DataView(buffer);
  if (data.byteLength >= 96 && data.getUint32(0, true) === data.byteLength && data.getUint16(34, true) === 0x504c) {
    const version = data.getUint32(8, true);
    const start = data.byteLength - data.getUint32(4, true);
    // Compressed, protected or origin-bound fonts require another decoder.
    if (![0x10000, 0x20001, 0x20002].includes(version) || data.getUint32(12, true) ||
        data.getUint16(32, true) || start < 96 || start > data.byteLength - 12) return;
    let pos = 80;
    for (let i = 0; i < 4; i++) {
      if (pos + 4 > start || data.getUint16(pos, true)) return;
      pos += 4 + data.getUint16(pos + 2, true);
    }
    if (pos > start || (version !== 0x10000 && (pos + 4 > start || data.getUint16(pos + 2, true)))) return;
    data = new DataView(buffer, start);
  }
  const signature = data.getUint32(0);
  if (signature !== 0x10000 && signature !== 0x4f54544f) return;
  const end = 12 + 16 * data.getUint16(4);
  if (end > data.byteLength) return;
  for (let pos = 12; pos < end; pos += 16) {
    if (data.getUint32(pos) !== 0x4f532f32) continue; // OS/2
    const offset = data.getUint32(pos + 8), length = data.getUint32(pos + 12);
    if (offset < end || length < 10 || offset + length > data.byteLength || data.getUint16(offset + 8)) return;
    return buffer.slice(data.byteOffset);
  }
}
