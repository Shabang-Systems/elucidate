declare const fontkit: {
  create(bytes: Uint8Array): { loca: { offsets:number[] }; hasGlyphForCodePoint(code: number): boolean };
};
export default fontkit;
