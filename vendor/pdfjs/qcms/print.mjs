import binary from "./wasm.mjs";

// Each document owns its WebAssembly memory, including the transform. Nothing
// is instantiated for documents without a CMYK print profile.
let module;
export class PrintTransform {
  constructor(profile) {
    module ??= new WebAssembly.Module(Uint8Array.from(atob(binary), c => c.charCodeAt(0)));
    const { exports } = new WebAssembly.Instance(module, { wbg: {
      __wbg_copyrgb_d60ce17bb05d9b67: ptr => this.copy(ptr, 3),
      __wbg_copyresult_b08ee7d273f295dd: (ptr, length) => this.copy(ptr, length),
      __wbg_makecssRGB_893bf0cd9fdb302d: ptr => this.copy(ptr, 3),
      __wbindgen_throw: () => { throw new Error("Invalid ICC profile"); },
      __wbindgen_init_externref_table: () => {},
    } });
    this.wasm = exports;
    exports.__wbindgen_start();
    // qcms DataType.CMYK, Intent.Perceptual
    this.handle = exports.qcms_transformer_from_memory(this.input(profile), profile.length, 5, 0);
    if (!this.handle) throw new Error("Unsupported CMYK profile");
    // Normalize unprinted paper to the white of the slide, including the
    // edges of separately rendered objects that meet the page background.
    const paper = new Uint8Array(3);
    this.getRgbItem([0, 0, 0, 0], 0, paper, 0);
    if (paper.every(value => value > 0) && paper.some(value => value < 255)) {
      this.tables = Array.from(paper, white =>
        Uint8ClampedArray.from({ length: 256 }, (_, i) => i * 255 / white));
    }
  }

  input(bytes) {
    const ptr = this.wasm.__wbindgen_malloc(bytes.length, 1);
    new Uint8Array(this.wasm.memory.buffer, ptr, bytes.length).set(bytes);
    return ptr;
  }

  copy(ptr, length) {
    const rgb = new Uint8Array(this.wasm.memory.buffer, ptr, length);
    if (this.tables) {
      const [red, green, blue] = this.tables;
      for (let i = 0; i < length; i += 3) {
        rgb[i] = red[rgb[i]];
        rgb[i + 1] = green[rgb[i + 1]];
        rgb[i + 2] = blue[rgb[i + 2]];
      }
    }
    if (!this.alpha && this.dest.set) this.dest.set(rgb, this.offset);
    else for (let i = 0, j = this.offset; i < length; i += 3, j += 3 + this.alpha) {
      this.dest[j] = rgb[i];
      this.dest[j + 1] = rgb[i + 1];
      this.dest[j + 2] = rgb[i + 2];
    }
  }

  getRgbItem(src, start, dest, offset) {
    this.dest = dest;
    this.offset = offset;
    this.alpha = 0;
    try {
      this.wasm.qcms_convert_four(this.handle, ...Uint8ClampedArray.from(
        src.slice(start, start + 4), value => value * 255), false);
    } finally { this.dest = null; }
  }

  getRgbBuffer(src, start, count, dest, offset, bits, alpha) {
    this.dest = dest;
    this.offset = offset;
    this.alpha = alpha;
    try {
      const scale = 255 / (2 ** bits - 1);
      while (count > 0) {
        const size = Math.min(count, 16384);
        const samples = src.subarray(start, start + 4 * size);
        const bytes = bits === 8 ? samples : Uint8ClampedArray.from(samples, value => value * scale);
        this.wasm.qcms_convert_array(this.handle, this.input(bytes), bytes.length);
        this.offset += size * (3 + alpha);
        start += 4 * size;
        count -= size;
      }
    } finally { this.dest = null; }
  }
}
