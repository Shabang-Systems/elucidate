declare const fontkit: {
  create(bytes: Uint8Array): {
    unitsPerEm: number;
    underlinePosition: number;
    underlineThickness: number;
    "OS/2": { yStrikeoutPosition: number; yStrikeoutSize: number };
    loca: { offsets:number[] }; hasGlyphForCodePoint(code: number): boolean;
  };
};
export default fontkit;
