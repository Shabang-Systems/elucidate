import { Inflate, PDFArray, type PDFObjectParser } from "../../vendor/export/pdf-lib.mjs";

const spaces = new Set([0, 9, 10, 12, 13, 32]);
const components = new Map([
  ["/G", 1], ["/DeviceGray", 1], ["/RGB", 3], ["/DeviceRGB", 3],
  ["/CMYK", 4], ["/DeviceCMYK", 4], ["/I", 1], ["/Indexed", 1],
]);

// The parser is just past BI. Binary pixels can contain both EI and text
// operators, so only resume parsing at an independently known boundary.
export function skipInlineImage(parser: PDFObjectParser, data: Uint8Array) {
  const { bytes } = parser;
  const header = new Map<string, string>();
  parser.skipWhitespaceAndComments();
  while (bytes.peek() === 47) {
    const key = parser.parseObject().toString();
    const value = parser.parseObject();
    const first = value instanceof PDFArray ? value.asArray()[0] : value;
    if (!first) return false;
    header.set(key, first.toString());
    parser.skipWhitespaceAndComments();
  }
  if (bytes.next() !== 73 || bytes.next() !== 68 || !spaces.has(bytes.next())) return false;
  let end = bytes.offset();
  if (data[end - 1] === 13 && data[end] === 10) end++;
  const entry = (key: string, alias: string) => header.get(key) ?? header.get(alias);
  const filter = entry("/Filter", "/F");
  const mask = entry("/ImageMask", "/IM") === "true";
  if (filter === undefined) {
    const channels = mask ? 1 : components.get(entry("/ColorSpace", "/CS") ?? "");
    const bits = mask ? 1 : Number(entry("/BitsPerComponent", "/BPC"));
    const width = Number(entry("/Width", "/W"));
    const height = Number(entry("/Height", "/H"));
    if (!channels || ![1, 2, 4, 8, 16].includes(bits)
      || ![width, height].every(n => Number.isSafeInteger(n) && n > 0)) return false;
    end += Math.ceil(width * channels * bits / 8) * height;
  } else if (filter === "/Fl" || filter === "/FlateDecode") {
    // Consume one zlib stream through its checksum without retaining its pixels.
    // Never force a finish, which would also accept truncated input.
    const decoder = new Inflate({ windowBits: 15 });
    decoder.onData = () => {
      if (decoder.strm.total_out > 128 * 1024 * 1024) throw new RangeError();
    };
    try {
      if (!decoder.push(data.subarray(end)) || !decoder.ended) return false;
    } catch {
      return false;
    }
    end += decoder.strm.next_in;
  } else if (filter === "/AHx" || filter === "/ASCIIHexDecode") {
    end = data.indexOf(62, end) + 1;
    if (!end) return false;
  } else if (filter === "/A85" || filter === "/ASCII85Decode") {
    end = data.indexOf(126, end);
    if (end < 0 || data[end + 1] !== 62) return false;
    end += 2;
  } else if (filter === "/RL" || filter === "/RunLengthDecode") {
    while (end < data.length && data[end] !== 128)
      end += data[end] < 128 ? data[end] + 2 : 2;
    end++;
  } else return false;

  if (!spaces.has(data[end])) return false;
  while (spaces.has(data[end])) end++;
  if (data[end] !== 69 || data[end + 1] !== 73
    || (end + 2 < data.length && !spaces.has(data[end + 2]))) return false;
  bytes.moveTo(end + 2);
  return mask ? "stencil" : "image";
}
