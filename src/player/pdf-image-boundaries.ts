import { Inflate } from "../../vendor/export/pdf-lib.mjs";

// Read through the checksum without retaining pixels. Forcing a finish would
// also accept a truncated stream, where the next PDF command is unknown.
export function flateEnd(data: Uint8Array, start: number) {
  const decoder = new Inflate({ windowBits: 15 });
  decoder.onData = () => {
    if (decoder.strm.total_out > 128 * 1024 * 1024) throw new RangeError();
  };
  try {
    if (decoder.push(data.subarray(start)) && decoder.ended) return start + decoder.strm.next_in;
  } catch {
    return;
  }
}

// Only a marker outside a length-delimited segment can end the JPEG.
// An EXIF thumbnail can contain its own complete JPEG, including its end.
export function jpegEnd(data: Uint8Array, start: number) {
  if (data[start] !== 0xff || data[start + 1] !== 0xd8) return;
  let scanning = false, sawScan = false;
  for (let i = start + 2; i < data.length;) {
    if (scanning) i = data.indexOf(0xff, i);
    if (i < 0 || data[i] !== 0xff) return;
    while (data[i] === 0xff) i++;
    const marker = data[i++];
    if (marker === 0xd9) return sawScan ? i : undefined;
    // Escaped FF and restart markers belong to the current scan.
    if (marker === 0 || (marker >= 0xd0 && marker <= 0xd7)) {
      if (!scanning) return;
      continue;
    }
    if (marker < 0xc0 || marker === 0xd8 || i + 2 > data.length) return;
    const length = data[i] * 256 + data[i + 1];
    if (length < 2 || i + length > data.length) return;
    i += length;
    scanning = marker === 0xda;
    if (scanning) sawScan = true;
  }
}
